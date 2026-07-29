#include <Wire.h>
#include <ArduinoBLE.h>
#include <DFRobot_MAX30102.h>
#include <math.h>

#define RING_ID  "RL-100001"
#define MPU_ADDR 0x68

DFRobot_MAX30102 particleSensor;

BLEService ringService("19B10000-E8F2-537E-4F6C-D104768A1214");
BLEStringCharacteristic dataChar(
  "19B10001-E8F2-537E-4F6C-D104768A1214",
  BLERead | BLENotify,
  220
);

/* ---------- MAX30102 ---------- */
int32_t SPO2 = -1, heartRate = -1;
int8_t SPO2Valid = 0, heartRateValid = 0;
int hrOut = -1, spo2Out = -1;
float hrEma = 0, spEma = 0;
bool fingerOn = false;
unsigned long lastGoodHrMs = 0;

/* Give mobile BLE more breathing room by running the blocking algo less often. */
const unsigned long BOOT_GRACE_MS = 20000;
const unsigned long ALGO_INTERVAL_MS = 12000;
unsigned long lastAlgoMs = 0;
bool bootGraceDone = false;

/* ---------- MPU-6050 ---------- */
int16_t AcX, AcY, AcZ, Tmp, GyX, GyY, GyZ;
float axg, ayg, azg, gxds, gyds, gzds;
float motionMag = 1.0f, linAcc = 0.0f, linAccEma = 0.0f, gyroMag = 0.0f;
unsigned long lastMpuMs = 0;

int stepCount = 0;
bool stepArmed = true;
unsigned long lastStepMs = 0;
const float STEP_PEAK_G = 0.32f;
const float STEP_RESET_G = 0.12f;
const unsigned long STEP_MIN_MS = 300;

enum FallState { IDLE, FREEFALL, IMPACT_WAIT, POST_IMPACT };
FallState fallState = IDLE;
unsigned long fallStageMs = 0;
bool fallDetected = false;
unsigned long fallHoldUntil = 0;
const float FF_G = 0.38f;
const float IMPACT_G = 2.60f;
const float GYRO_STILL_DPS = 35.0f;
const unsigned long FF_TIMEOUT_MS = 700;
const unsigned long STILL_WINDOW_MS = 2200;

/* ---------- BLE ---------- */
unsigned long lastReportMs = 0;
const unsigned long REPORT_INTERVAL_MS = 1000;
unsigned long packetSeq = 0;
BLEDevice central;

/* ================= MPU ================= */
void setupMPU() {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(0x6B);
  Wire.write(0x00);
  Wire.endTransmission(true);
}

bool readMPU() {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(0x3B);
  if (Wire.endTransmission(false) != 0) return false;
  if (Wire.requestFrom(MPU_ADDR, 14, true) != 14) return false;

  AcX = Wire.read() << 8 | Wire.read();
  AcY = Wire.read() << 8 | Wire.read();
  AcZ = Wire.read() << 8 | Wire.read();
  Tmp = Wire.read() << 8 | Wire.read();
  GyX = Wire.read() << 8 | Wire.read();
  GyY = Wire.read() << 8 | Wire.read();
  GyZ = Wire.read() << 8 | Wire.read();

  axg = AcX / 16384.0f;
  ayg = AcY / 16384.0f;
  azg = AcZ / 16384.0f;
  gxds = GyX / 131.0f;
  gyds = GyY / 131.0f;
  gzds = GyZ / 131.0f;

  motionMag = sqrtf(axg * axg + ayg * ayg + azg * azg);
  linAcc = fabsf(motionMag - 1.0f);
  linAccEma = 0.92f * linAccEma + 0.08f * linAcc;
  gyroMag = sqrtf(gxds * gxds + gyds * gyds + gzds * gzds);
  return true;
}

void updateSteps() {
  unsigned long now = millis();
  if (!stepArmed && linAcc < STEP_RESET_G) stepArmed = true;
  if (stepArmed && linAcc > STEP_PEAK_G) {
    unsigned long dt = now - lastStepMs;
    if (linAccEma > 0.04f && dt > STEP_MIN_MS) {
      stepCount++;
      lastStepMs = now;
    } else if (lastStepMs == 0) {
      lastStepMs = now;
    }
    stepArmed = false;
  }
}

void updateFall() {
  unsigned long now = millis();
  switch (fallState) {
    case IDLE:
      if (motionMag < FF_G && gyroMag < 120.0f) {
        fallState = FREEFALL;
        fallStageMs = now;
      }
      break;

    case FREEFALL:
      if (motionMag > IMPACT_G) {
        fallState = IMPACT_WAIT;
        fallStageMs = now;
      } else if (now - fallStageMs > FF_TIMEOUT_MS) {
        fallState = IDLE;
      }
      break;

    case IMPACT_WAIT:
      if (
        now - fallStageMs > STILL_WINDOW_MS &&
        linAcc < 0.10f &&
        gyroMag < GYRO_STILL_DPS &&
        motionMag > 0.82f && motionMag < 1.18f
      ) {
        fallDetected = true;
        fallHoldUntil = now + 4000;
        fallState = POST_IMPACT;
      } else if (now - fallStageMs > 3200) {
        fallState = IDLE;
      }
      break;

    case POST_IMPACT:
      if (now > fallHoldUntil) {
        fallDetected = false;
        fallState = IDLE;
      }
      break;
  }
}

/* ================= MAX30102 ================= */
void setupMAX() {
  while (!particleSensor.begin()) {
    Serial.println("MAX30102 not found");
    delay(1000);
  }

  particleSensor.sensorConfiguration(
    50,
    SAMPLEAVG_4,
    MODE_MULTILED,
    SAMPLERATE_100,
    PULSEWIDTH_411,
    ADCRANGE_16384
  );
}

void runAlgoIfDue() {
  unsigned long now = millis();
  if (!bootGraceDone) {
    if (now < BOOT_GRACE_MS) return;
    bootGraceDone = true;
    lastAlgoMs = now - ALGO_INTERVAL_MS;
  }
  if (now - lastAlgoMs < ALGO_INTERVAL_MS) return;

  lastAlgoMs = now;
  BLE.poll();

  particleSensor.heartrateAndOxygenSaturation(
    &SPO2, &SPO2Valid, &heartRate, &heartRateValid
  );

  BLE.poll();

  fingerOn = (heartRateValid || SPO2Valid);
  if (!fingerOn) {
    if (millis() - lastGoodHrMs > 10000) {
      hrOut = -1;
      spo2Out = -1;
      hrEma = 0;
      spEma = 0;
    }
    return;
  }

  bool tooShaky = linAccEma > 0.25f;
  bool hrOk = heartRateValid && heartRate >= 45 && heartRate <= 175;
  bool spOk = SPO2Valid && SPO2 >= 88 && SPO2 <= 100;

  if (hrOk && !tooShaky) {
    hrEma = (hrEma == 0) ? heartRate : 0.75f * hrEma + 0.25f * heartRate;
    hrOut = (int)(hrEma + 0.5f);
    lastGoodHrMs = millis();
  }
  if (spOk && !tooShaky) {
    spEma = (spEma == 0) ? SPO2 : 0.75f * spEma + 0.25f * SPO2;
    spo2Out = (int)(spEma + 0.5f);
  }
}

/* ================= BLE ================= */
void setupBLE() {
  if (!BLE.begin()) {
    Serial.println("BLE start failed");
    while (1);
  }

  BLE.setLocalName(RING_ID);
  BLE.setDeviceName(RING_ID);
  BLE.setAdvertisedService(ringService);
  ringService.addCharacteristic(dataChar);
  BLE.addService(ringService);
  dataChar.writeValue("starting");
  BLE.advertise();

  Serial.print("Advertising as ");
  Serial.println(RING_ID);
  Serial.print("BLE addr: ");
  Serial.println(BLE.address());
}

void publishPayload() {
  char payload[220];
  snprintf(
    payload,
    sizeof(payload),
    "id=%s,seq=%lu,uptime=%lu,hr=%d,spo2=%d,finger=%d,ax=%.3f,ay=%.3f,az=%.3f,motion=%.3f,linacc=%.3f,steps=%d,fall=%d",
    RING_ID,
    packetSeq++,
    millis(),
    hrOut,
    spo2Out,
    fingerOn ? 1 : 0,
    axg,
    ayg,
    azg,
    motionMag,
    linAcc,
    stepCount,
    fallDetected ? 1 : 0
  );

  if (central && central.connected()) {
    dataChar.writeValue(payload);
  }
  Serial.println(payload);
}

void handleBleLink() {
  BLE.poll();

  if (central) {
    if (!central.connected()) {
      Serial.println("Central disconnected — advertising again");
      central = BLEDevice();
      BLE.advertise();
    }
    return;
  }

  BLEDevice c = BLE.central();
  if (c) {
    central = c;
    Serial.print("Central connected: ");
    Serial.println(central.address());
  }
}

/* ================= main ================= */
void setup() {
  Serial.begin(115200);
  Wire.begin();
  Wire.setClock(400000);
  setupMPU();
  setupMAX();
  setupBLE();
  Serial.println("Ring started. Boot grace = 20 s (pair now before HR algo starts)");
}

void loop() {
  handleBleLink();
  unsigned long now = millis();

  if (now - lastMpuMs >= 50) {
    lastMpuMs = now;
    if (readMPU()) {
      updateSteps();
      updateFall();
    }
  }

  if (now - lastReportMs >= REPORT_INTERVAL_MS) {
    lastReportMs = now;
    publishPayload();
    BLE.poll();
  }

  runAlgoIfDue();
  BLE.poll();
  delay(2);
}
