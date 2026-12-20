import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Info,
  Mic,
  MicOff,
  Save,
  Sparkles,
  ThumbsUp,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  CATEGORY_LABELS,
  ISSUE_CATEGORIES,
  type AiAnalysisResult,
  type IssueCategory,
} from '@civicsense/shared';
import { api } from '@/services/api';
import { useAppStore } from '@/store/useAppStore';
import { LocationPickerMap } from '@/components/maps/LocationPickerMap';
import { Button, DemoBadge, ErrorBanner, Input, PriorityBadge, Select, Textarea } from '@/components/ui/primitives';
import { compressImageFile, formatCategory } from '@/utils/format';

interface DuplicateMatch {
  issueId: string;
  complaintId: string;
  title: string;
  category: string;
  status: string;
  address: string;
  wardName?: string;
  imageUrl?: string;
  uniqueSupportCount: number;
  priorityScore: number;
  priorityLevel: 'critical' | 'high' | 'medium' | 'low';
  distanceMeters: number;
  matchScore: number;
  matchReason: string;
  createdAt: string;
}

const DEMO_SAMPLES = [
  { url: '/samples/drainage-blocked-before.jpg', label: 'Blocked Hospital Drain (Demo Story 1)', category: 'drainage_blockage' as IssueCategory, lat: 18.4581, lng: 73.8586, address: 'Bharati Vidyapeeth Hospital Road, Katraj, Pune', hint: 'Blocked stormwater drain near Bharati Hospital road' },
  { url: '/samples/pothole-before.jpg', label: 'Deep Road Pothole', category: 'pothole' as IssueCategory, lat: 18.5598, lng: 73.7885, address: 'Baner Road, Near Balewadi Turn, Pune', hint: 'Large asphalt pothole on arterial lane' },
  { url: '/samples/open-manhole.jpg', label: 'Uncovered Manhole (Safety Override)', category: 'open_manhole' as IssueCategory, lat: 18.5236, lng: 73.8415, address: 'JM Road, Shivajinagar, Pune', hint: 'Open uncovered manhole hazard' },
  { url: '/samples/garbage-overflow.jpg', label: 'Overflowing Waste Bin', category: 'garbage_overflow' as IssueCategory, lat: 18.5056, lng: 73.9272, address: 'Hadapsar-Magarpatta Connector, Pune', hint: 'Garbage overflowing municipal bin' },
];

export function ReportIssuePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { reportDraft, saveReportDraft, clearReportDraft } = useAppStore();
  const fileRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [images, setImages] = useState<Array<{ url: string; caption?: string; isSample?: boolean }>>(
    reportDraft?.images ?? []
  );
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [aiResult, setAiResult] = useState<AiAnalysisResult | null>(null);

  const [title, setTitle] = useState(reportDraft?.title ?? '');
  const [description, setDescription] = useState(reportDraft?.description ?? '');
  const [category, setCategory] = useState<IssueCategory>(
    (reportDraft?.category as IssueCategory) ?? 'drainage_blockage'
  );
  const [severity, setSeverity] = useState<number>(reportDraft?.severity ?? 4);
  const [electricalHazard, setElectricalHazard] = useState(false);
  const [lat, setLat] = useState<number>(reportDraft?.lat ?? 18.4581);
  const [lng, setLng] = useState<number>(reportDraft?.lng ?? 73.8586);
  const [address, setAddress] = useState(
    reportDraft?.address ?? 'Bharati Vidyapeeth Hospital Road, Katraj, Pune'
  );
  const [landmark, setLandmark] = useState(reportDraft?.landmark ?? 'Bharati Hospital Emergency Gate');
  const [wardId, setWardId] = useState<string | undefined>(undefined);
  const [wardName, setWardName] = useState('Katraj');
  const [isAnonymousPublic, setIsAnonymousPublic] = useState(true);

  const [duplicates, setDuplicates] = useState<DuplicateMatch[]>([]);
  const [checkingDup, setCheckingDup] = useState(false);
  const [forceNewIssue, setForceNewIssue] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedIssue, setSubmittedIssue] = useState<{ complaintId: string; _id: string; priorityScore: number; priorityLevel: string } | null>(null);
  const [supportingId, setSupportingId] = useState<string | null>(null);
  const [idempotencyKey] = useState(() => `cs-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`);

  // Voice reporting state
  const [listening, setListening] = useState(false);

  // Restore / persist draft
  useEffect(() => {
    const timer = setTimeout(() => {
      if (title || description || images.length > 0) {
        saveReportDraft({ title, description, category, severity, address, landmark, lat, lng, images, updatedAt: new Date().toISOString() });
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [title, description, category, severity, address, landmark, lat, lng, images, saveReportDraft]);

  const handleFileUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError('');
    setUploading(true);
    try {
      const formData = new FormData();
      const files = Array.from(fileList).slice(0, 4);
      for (const f of files) {
        const compressed = await compressImageFile(f);
        formData.append('images', compressed);
      }
      const res = await api.post<{ images: Array<{ url: string; caption?: string }> }>('/uploads/images', formData);
      const added = res.data?.images ?? [];
      setImages((prev) => [...prev, ...added].slice(0, 5));
      toast.success(`${added.length} photo(s) uploaded and EXIF metadata stripped.`);
    } catch (err) {
      setError((err as Error).message || 'Image upload failed. Please try JPEG, PNG, or WebP.');
    } finally {
      setUploading(false);
    }
  };

  const selectSample = async (sample: (typeof DEMO_SAMPLES)[number]) => {
    setImages([{ url: sample.url, caption: sample.label, isSample: true }]);
    setCategory(sample.category);
    setLat(sample.lat);
    setLng(sample.lng);
    setAddress(sample.address);
    setError('');
    toast.success(`Selected sample photo: ${sample.label}`);
    // Automatically run AI/fallback analysis for seamless 1-click demo UX
    await runAiAnalysis(sample.url, sample.hint);
  };

  const runAiAnalysis = async (urlOverride?: string, hintOverride?: string) => {
    const targetUrl = urlOverride ?? images[0]?.url;
    setAnalyzing(true);
    setError('');
    try {
      const res = await api.post<AiAnalysisResult>('/uploads/analyze-image', {
        sampleUrl: targetUrl,
        hint: hintOverride ?? `${category} ${title} ${description}`,
      });
      if (res.data) {
        setAiResult(res.data);
        setCategory(res.data.category);
        if (!title || urlOverride) setTitle(res.data.suggestedTitle);
        if (!description || urlOverride) setDescription(res.data.description);
        setSeverity(res.data.severity);
      }
    } catch {
      toast.info('AI service unavailable — please fill details manually.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleLocationChange = async (nextLat: number, nextLng: number) => {
    setLat(nextLat);
    setLng(nextLng);
    try {
      const res = await api.get<{ address: string; landmark: string; wardId?: string; wardName?: string }>(
        `/geocode/reverse?lat=${nextLat}&lng=${nextLng}`
      );
      if (res.data) {
        setAddress(res.data.address);
        setLandmark(res.data.landmark);
        setWardId(res.data.wardId);
        if (res.data.wardName) setWardName(res.data.wardName);
      }
    } catch {
      // Keep manual address
    }
  };

  const detectGps = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported by your browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        handleLocationChange(pos.coords.latitude, pos.coords.longitude);
        toast.success('Current GPS coordinates captured.');
      },
      () => {
        toast.error('GPS permission denied — drag the map pin manually.');
      },
      { timeout: 7000 }
    );
  };

  const toggleVoice = () => {
    const SpeechRec = (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SpeechRec) {
      toast.error('Voice recognition is not supported in this browser.');
      return;
    }
    if (listening) {
      setListening(false);
      return;
    }
    const rec = new (SpeechRec as new () => {
      lang: string;
      interimResults: boolean;
      onresult: (e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
    })();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript ?? '';
      if (transcript) {
        setDescription((prev) => (prev ? `${prev} ${transcript}` : transcript));
        toast.success('Voice description added (editable).');
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  const goToReview = async () => {
    setError('');
    if (title.trim().length < 4) return setError('Please enter a brief issue title (at least 4 characters).');
    if (description.trim().length < 8) return setError('Please add a short description of the problem.');
    setStep(3);
    setCheckingDup(true);
    try {
      const res = await api.post<{ matches: DuplicateMatch[] }>('/issues/duplicates', {
        lng,
        lat,
        category,
        title,
        description,
      });
      setDuplicates(res.data?.matches ?? []);
    } catch {
      setDuplicates([]);
    } finally {
      setCheckingDup(false);
    }
  };

  const supportExisting = async (dup: DuplicateMatch) => {
    setSupportingId(dup.issueId);
    setError('');
    try {
      const res = await api.post<{ uniqueSupportCount: number; previousScore: number; priorityScore: number; priorityLevel: string }>(
        `/issues/${dup.issueId}/support`,
        {
          note: description || 'Citizen supported existing nearby report.',
          images: images.length > 0 ? images : undefined,
        }
      );
      clearReportDraft();
      toast.success(
        `Supported ${dup.complaintId}! Impact score updated ${res.data?.previousScore} → ${res.data?.priorityScore}/100.`
      );
      navigate(`/citizen/complaints/${dup.issueId}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSupportingId(null);
    }
  };

  const submitNew = async () => {
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await api.post<{ issue: { complaintId: string; _id: string; priorityScore: number; priorityLevel: string } }>(
        '/issues',
        {
          title: title.trim(),
          description: description.trim(),
          category,
          severity,
          lng,
          lat,
          address: address.trim(),
          landmark: landmark.trim(),
          wardId,
          isAnonymousPublic,
          electricalHazardFlag: electricalHazard,
          idempotencyKey,
          images,
          forceNewIssue,
          aiSuggestedCategory: aiResult?.category,
        }
      );
      clearReportDraft();
      setSubmittedIssue(res.data!.issue);
      toast.success(`Complaint ${res.data!.issue.complaintId} submitted.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedIssue) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-border bg-surface p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-teal-50 text-brand">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <h1 className="font-heading text-[24px] font-bold text-text-primary">Complaint Submitted</h1>
        <p className="mt-2 text-[14px] text-text-secondary">
          Authorized municipal officers have been notified and the city map has been updated.
        </p>
        <div className="my-5 rounded-lg border border-border bg-bg p-4">
          <div className="text-[11.5px] uppercase tracking-wide text-text-secondary">Complaint ID</div>
          <div className="mono-id mt-1 text-[20px] font-bold text-brand">{submittedIssue.complaintId}</div>
          <div className="mt-2 flex items-center justify-center gap-2">
            <PriorityBadge level={submittedIssue.priorityLevel as 'critical' | 'high' | 'medium' | 'low'} score={submittedIssue.priorityScore} showScore />
          </div>
        </div>
        <div className="flex flex-wrap justify-center gap-2.5">
          <Link to={`/citizen/complaints/${submittedIssue._id}`}>
            <Button>View Complaint Details</Button>
          </Link>
          <Link to={`/track?id=${submittedIssue.complaintId}`}>
            <Button variant="secondary">Public Tracking Link</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-[24px] font-bold text-text-primary">Report a Civic Issue</h1>
          <p className="text-[13px] text-text-secondary">Three quick steps — drafts auto-save locally if connectivity drops.</p>
        </div>
        <DemoBadge label="Draft Auto-Saved" />
      </div>

      {/* Stepper */}
      <ol className="mb-6 grid grid-cols-3 gap-2">
        {[
          { num: 1, label: t('report.step1'), short: 'Photo' },
          { num: 2, label: t('report.step2'), short: 'Locate' },
          { num: 3, label: t('report.step3'), short: 'Review' },
        ].map((s) => (
          <li
            key={s.num}
            className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-[12.5px] font-medium sm:justify-start sm:gap-2 sm:px-3 sm:py-2.5 sm:text-[13px] ${
              step === s.num
                ? 'border-brand bg-brand-tint text-brand'
                : step > s.num
                  ? 'border-teal-200 bg-surface text-text-primary'
                  : 'border-border bg-surface text-text-secondary'
            }`}
          >
            <span
              className={`mono-id flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold sm:h-6 sm:w-6 sm:text-[11.5px] ${
                step >= s.num ? 'bg-brand text-brand-fg' : 'bg-surface-muted text-text-secondary'
              }`}
            >
              {s.num}
            </span>
            <span className="truncate sm:hidden">{s.short}</span>
            <span className="hidden truncate sm:inline">{s.label}</span>
          </li>
        ))}
      </ol>

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} />
        </div>
      )}

      {/* STEP 1 — CAPTURE */}
      {step === 1 && (
        <div className="space-y-5 rounded-xl border border-border bg-surface p-5 sm:p-6">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFileUpload(e.dataTransfer.files);
            }}
            className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-border-strong bg-bg/60 px-6 py-10 text-center"
          >
            <Upload className="mb-3 h-7 w-7 text-brand" />
            <p className="text-[14px] font-medium text-text-primary">{t('report.uploadHint')}</p>
            <p className="mt-1 text-[12px] text-text-secondary">JPEG, PNG, or WebP · Max 8 MB · EXIF location metadata stripped automatically</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                multiple
                className="hidden"
                onChange={(e) => handleFileUpload(e.target.files)}
              />
              <Button loading={uploading} onClick={() => fileRef.current?.click()}>
                <Camera className="h-4 w-4" />
                Upload / Take Photo
              </Button>
            </div>
          </div>

          {images.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {images.map((img, idx) => (
                <div key={`${img.url}-${idx}`} className="group relative overflow-hidden rounded-lg border border-border">
                  <img src={img.url} alt={img.caption || 'Uploaded issue'} className="aspect-[4/3] w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove image"
                    className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-md bg-black/70 text-white hover:bg-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Demo Sample Photos */}
          <div className="border-t border-border pt-4">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-[12.5px] font-semibold text-text-primary">Quick Demo Sample Photographs</span>
              <DemoBadge label="Hackathon Demo Mode" />
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {DEMO_SAMPLES.map((s) => (
                <button
                  key={s.url}
                  type="button"
                  onClick={() => selectSample(s)}
                  className="overflow-hidden rounded-lg border border-border bg-bg text-left transition-colors hover:border-brand"
                >
                  <img src={s.url} alt={s.label} className="aspect-[4/3] w-full object-cover" />
                  <div className="p-2 text-[11.5px] font-medium leading-tight text-text-primary">{s.label}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end border-t border-border pt-4">
            <Button
              onClick={() => {
                setStep(2);
                if (images.length > 0 && !aiResult) runAiAnalysis();
              }}
            >
              Continue to Detect & Locate
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* STEP 2 — DETECT AND LOCATE */}
      {step === 2 && (
        <div className="space-y-5 rounded-xl border border-border bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-bg px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-[12.5px]">
              <Sparkles className="h-4 w-4 text-brand" />
              <span className="font-medium text-text-primary">
                {analyzing
                  ? 'Analyzing photograph...'
                  : aiResult
                    ? aiResult.provider === 'gemini'
                      ? 'Gemini AI suggestion applied — review & edit every field'
                      : 'Rule-based fallback suggestion applied — review & edit every field'
                    : 'Run image triage to pre-fill category and description'}
              </span>
            </div>
            <Button size="xs" variant="secondary" loading={analyzing} onClick={() => runAiAnalysis()}>
              {t('report.detectBtn')}
            </Button>
          </div>

          {aiResult && (
            <div className="flex items-start gap-2 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-[12px] text-blue-900 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div>
                <strong>Uncertainty note:</strong> {aiResult.uncertainty}
                {aiResult.visibleHazards.length > 0 && (
                  <div className="mt-1">Visible hazards noted: {aiResult.visibleHazards.join(' · ')}</div>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="space-y-3.5">
              <div>
                <label className="mb-1 block text-[12.5px] font-medium">Category</label>
                <Select value={category} onChange={(e) => setCategory(e.target.value as IssueCategory)}>
                  {ISSUE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-[12.5px] font-medium">Issue Title</label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Short factual summary" />
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[12.5px] font-medium">Description</label>
                  <button
                    type="button"
                    onClick={toggleVoice}
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11.5px] font-medium ${
                      listening ? 'bg-red-100 text-red-700' : 'text-brand hover:bg-brand-tint'
                    }`}
                  >
                    {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                    {listening ? 'Listening...' : t('report.voiceBtn')}
                  </button>
                </div>
                <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe the visible condition and safety impact..." />
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between text-[12.5px]">
                  <label className="font-medium">Estimated Severity</label>
                  <span className="mono-id font-semibold text-brand">{severity} / 5</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={severity}
                  onChange={(e) => setSeverity(Number(e.target.value))}
                  className="w-full accent-[#0F766E]"
                />
                <div className="flex justify-between text-[10.5px] text-text-secondary">
                  <span>Minor</span><span>Moderate</span><span>Severe Hazard</span>
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2 rounded-md border border-border bg-bg p-2.5 text-[12.5px]">
                <input
                  type="checkbox"
                  checked={electricalHazard}
                  onChange={(e) => setElectricalHazard(e.target.checked)}
                />
                <span>Exposed wiring or immediate electrical hazard (flags urgent human review)</span>
              </label>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-[12.5px] font-medium">Pin Exact Location (drag or click map)</label>
                <Button size="xs" variant="secondary" type="button" onClick={detectGps}>
                  <Crosshair className="h-3.5 w-3.5" />
                  {t('report.useGps')}
                </Button>
              </div>
              <LocationPickerMap lat={lat} lng={lng} onChange={handleLocationChange} height="240px" />
              <div className="grid grid-cols-2 gap-2 text-[11px] text-text-secondary">
                <span className="mono-id rounded bg-surface-muted px-2 py-1">Lat: {lat.toFixed(5)}</span>
                <span className="mono-id rounded bg-surface-muted px-2 py-1">Lng: {lng.toFixed(5)}</span>
              </div>
              <div>
                <label className="mb-1 block text-[12.5px] font-medium">Address ({wardName})</label>
                <Input value={address} onChange={(e) => setAddress(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-[12.5px] font-medium">Landmark</label>
                <Input value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="Nearest bus stop, hospital, signal..." />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-border pt-4">
            <Button variant="secondary" onClick={() => setStep(1)}>
              <ChevronLeft className="h-4 w-4" /> Back
            </Button>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => toast.success('Draft saved locally.')}>
                <Save className="h-3.5 w-3.5" /> Save Draft
              </Button>
              <Button onClick={goToReview}>
                Check Duplicates & Review
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3 — REVIEW, DUPLICATE DETECTION & SUBMIT */}
      {step === 3 && (
        <div className="space-y-5 rounded-xl border border-border bg-surface p-5 sm:p-6">
          {/* Smart Duplicate Detection Panel */}
          {checkingDup ? (
            <div className="rounded-lg border border-border bg-bg p-4 text-[13px] text-text-secondary">
              Checking nearby active complaints within 50m (geospatial 2dsphere index)...
            </div>
          ) : duplicates.length > 0 && !forceNewIssue ? (
            <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 dark:border-amber-800 dark:bg-amber-950/30">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#CA8A04]" />
                <div className="flex-1">
                  <h2 className="text-[15px] font-semibold text-text-primary">{t('report.duplicateTitle')}</h2>
                  <p className="mt-0.5 text-[12.5px] text-text-secondary">
                    Supporting an existing report increases its verified unique citizen count and recalculates priority immediately without fragmenting crew assignments.
                  </p>

                  <div className="mt-3 space-y-2.5">
                    {duplicates.map((dup) => (
                      <div key={dup.issueId} className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface p-3">
                        {dup.imageUrl && (
                          <img src={dup.imageUrl} alt={dup.title} className="h-16 w-20 rounded-md object-cover" />
                        )}
                        <div className="min-w-[200px] flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="mono-id text-[11px] font-semibold text-brand">{dup.complaintId}</span>
                            <PriorityBadge level={dup.priorityLevel} score={dup.priorityScore} showScore />
                            <span className="text-[11px] font-medium text-text-secondary">{dup.distanceMeters}m away</span>
                          </div>
                          <p className="mt-0.5 text-[13.5px] font-semibold text-text-primary">{dup.title}</p>
                          <p className="text-[11.5px] text-text-secondary">
                            {dup.uniqueSupportCount} unique supporter(s) · {dup.matchReason}
                          </p>
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <Button size="sm" loading={supportingId === dup.issueId} onClick={() => supportExisting(dup)}>
                            <ThumbsUp className="h-3.5 w-3.5" />
                            {t('report.supportExisting')}
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setForceNewIssue(true)}
                    className="mt-3 text-[12.5px] font-medium text-text-secondary underline hover:text-text-primary"
                  >
                    {t('report.differentIssue')} — proceed to submit a new complaint
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-md border border-teal-200 bg-teal-50/70 px-3.5 py-2.5 text-[12.5px] text-teal-900 dark:border-teal-900 dark:bg-teal-950/30 dark:text-teal-200">
              {forceNewIssue
                ? 'Submitting as a separate new issue as confirmed.'
                : 'No similar active complaint found within 50 meters.'}
            </div>
          )}

          {/* Review Summary */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
            {images[0]?.url && (
              <img src={images[0].url} alt="Submission preview" className="aspect-[4/3] w-full rounded-lg border border-border object-cover md:col-span-4" />
            )}
            <dl className="grid grid-cols-2 gap-3 text-[13px] md:col-span-8">
              <div className="col-span-2">
                <dt className="text-[11.5px] text-text-secondary">Title</dt>
                <dd className="text-[15px] font-semibold text-text-primary">{title}</dd>
              </div>
              <div>
                <dt className="text-[11.5px] text-text-secondary">Category</dt>
                <dd className="font-medium">{formatCategory(category)}</dd>
              </div>
              <div>
                <dt className="text-[11.5px] text-text-secondary">Severity (self/AI-assisted)</dt>
                <dd className="font-medium">{severity} / 5</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[11.5px] text-text-secondary">Location</dt>
                <dd className="font-medium">{address}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[11.5px] text-text-secondary">Description</dt>
                <dd className="text-text-secondary">{description}</dd>
              </div>
            </dl>
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-md border border-border bg-bg p-3 text-[12.5px]">
            <input
              type="checkbox"
              checked={isAnonymousPublic}
              onChange={(e) => setIsAnonymousPublic(e.target.checked)}
            />
            <span>Hide my name and generalize exact GPS coordinates (~200m) on the public map.</span>
          </label>

          <div className="flex items-center justify-between border-t border-border pt-4">
            <Button variant="secondary" onClick={() => setStep(2)}>
              <ChevronLeft className="h-4 w-4" /> Edit Details
            </Button>
            <Button size="lg" loading={submitting} onClick={submitNew}>
              {t('report.submit')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
