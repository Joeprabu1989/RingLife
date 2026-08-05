import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { FileText, Loader2, Sparkles, Trash2, Upload, Camera } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/api";

const DOC_TYPES = [
  { key: "prescription", label: "Prescriptions" },
  { key: "report", label: "Reports" },
  { key: "scan", label: "Scans" },
];

function DocCard({ doc, onDelete }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col gap-3" data-testid={`doc-card-${doc.id}`}>
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <div className="grid place-items-center h-10 w-10 rounded-xl bg-blue-50 text-blue-700 border border-blue-100">
            <FileText className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-slate-900 truncate">{doc.original_filename}</div>
            <div className="text-xs text-slate-500">
              {(doc.size / 1024).toFixed(1)} KB · {new Date(doc.created_at).toLocaleDateString()}
            </div>
          </div>
        </div>
        <Button variant="ghost" size="icon" onClick={() => onDelete(doc.id)} className="text-slate-500 hover:text-red-600" data-testid={`doc-delete-${doc.id}`}>
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-sm text-slate-700">
        <div className="flex items-center gap-1.5 text-xs uppercase tracking-widest text-blue-700 font-semibold">
          <Sparkles className="h-3.5 w-3.5" /> AI Summary
        </div>
        {doc.summarizing || !doc.summary ? (
          <div className="mt-2 space-y-2">
            <Skeleton className="h-3 w-4/5" />
            <Skeleton className="h-3 w-3/5" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        ) : (
          <div className="mt-2 whitespace-pre-wrap leading-relaxed">{doc.summary}</div>
        )}
      </div>
    </div>
  );
}

export default function Documents() {
  const navigate = useNavigate();
  const [docs, setDocs] = useState([]);
  const [tab, setTab] = useState("prescription");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef();

  const load = async () => {
    try {
      const { data } = await api.get("/documents");
      setDocs(data);
    } catch { /* ignore */ }
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, []);

  const onUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return toast.error("Max 10MB");
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("doc_type", tab);
      await api.post("/documents/upload", fd, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success("Uploaded — AI is summarizing…");
      load();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (id) => {
    try {
      await api.delete(`/documents/${id}`);
      setDocs((d) => d.filter((x) => x.id !== id));
      toast.success("Deleted");
    } catch { toast.error("Delete failed"); }
  };

  const filtered = docs.filter((d) => d.doc_type === tab);

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-10 md:py-16">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="text-xs uppercase tracking-widest font-semibold text-emerald-700">Profile setup</div>
            <h1 className="mt-2 text-4xl md:text-5xl font-extrabold text-slate-900 tracking-tight" style={{ fontFamily: "Manrope" }}>
              Medical documents
            </h1>
            <p className="mt-3 text-slate-600 text-lg">Upload prescriptions, reports and scans. Claude Sonnet 4.5 will summarize each in seconds.</p>
          </div>
          <Button onClick={() => navigate("/dashboard")} variant="outline" className="h-12 rounded-xl border-slate-300" data-testid="documents-skip-btn">
            Skip for now
          </Button>
        </div>

        <button
          onClick={() => navigate("/medicines")}
          className="mt-6 w-full rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-50 to-white p-5 hover:from-blue-100 flex items-center gap-4 text-left transition-all"
          data-testid="documents-scan-med-btn"
        >
          <div className="grid place-items-center h-12 w-12 rounded-2xl bg-blue-600 text-white shadow">
            <Camera className="h-5 w-5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-bold text-slate-900 flex items-center gap-1.5">
              Scan a medicine strip <Sparkles className="h-4 w-4 text-blue-600" />
            </div>
            <div className="text-sm text-slate-600 mt-0.5">
              Point your camera at any strip — AI reads the name & dosage and adds it to your list.
            </div>
          </div>
          <div className="text-blue-700 font-semibold text-sm shrink-0">Open →</div>
        </button>

        <Tabs value={tab} onValueChange={setTab} className="mt-8">
          <TabsList className="rounded-full p-1 bg-slate-100">
            {DOC_TYPES.map((t) => (
              <TabsTrigger key={t.key} value={t.key} className="rounded-full px-5 h-9" data-testid={`doc-tab-${t.key}`}>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>

          {DOC_TYPES.map((t) => (
            <TabsContent key={t.key} value={t.key} className="mt-6 space-y-4">
              <div
                className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-8 text-center hover:border-blue-400 transition-colors cursor-pointer"
                onClick={() => fileRef.current?.click()}
                data-testid={`doc-upload-dropzone-${t.key}`}
              >
                <div className="grid place-items-center h-14 w-14 rounded-full bg-blue-50 border border-blue-100 mx-auto">
                  <Upload className="h-6 w-6 text-blue-600" />
                </div>
                <div className="mt-3 text-lg font-semibold text-slate-900">Drop a file or click to upload</div>
                <div className="text-sm text-slate-500 mt-1">PDF · JPG · PNG · WEBP · Max 10MB</div>
                {busy && (
                  <div className="mt-3 inline-flex items-center gap-2 text-sm text-blue-700">
                    <Loader2 className="h-4 w-4 animate-spin" /> Uploading…
                  </div>
                )}
              </div>

              {filtered.length === 0 && !busy && (
                <div className="text-center text-slate-500 py-6">No {t.label.toLowerCase()} uploaded yet.</div>
              )}

              <div className="grid md:grid-cols-2 gap-4">
                {filtered.map((d) => <DocCard key={d.id} doc={d} onDelete={onDelete} />)}
              </div>
            </TabsContent>
          ))}
        </Tabs>

        <input ref={fileRef} type="file" className="hidden" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={onUpload} data-testid="doc-file-input" />

        <div className="mt-10 flex justify-end">
          <Button onClick={() => navigate("/dashboard")} className="h-14 rounded-xl bg-blue-600 hover:bg-blue-700 px-8 font-semibold" data-testid="documents-continue-btn">
            Go to dashboard
          </Button>
        </div>
      </div>
    </div>
  );
}
