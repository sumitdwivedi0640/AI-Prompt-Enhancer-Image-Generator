import { FormEvent, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";

type GenerateResponse = {
  original_prompt: string;
  enhanced_prompt: string;
  negative_prompt: string;
  llm_provider: string;
  image_url: string;
  images: {
    original_url: string;
    enhanced_url: string;
  };
};

type StyleTransferResponse = {
  style: string;
  input_image_url: string;
  styled_image_url: string;
  styled_image_path: string;
};

type BatchStyleTransferResponse = {
  input_image_url: string;
  outputs: Array<{
    style: string;
    styled_image_url: string;
    styled_image_path: string;
  }>;
};

type PromptBatchResult = {
  style: string;
  data: GenerateResponse;
};

type PromptHistoryItem = {
  id: string;
  prompt: string;
  style: string;
  originalUrl: string;
  enhancedUrl: string;
};

type HistoryRecord = {
  timestamp: string;
  type: "text2img" | "img2img-single" | "img2img-batch";
  style: string | null;
  original_prompt?: string;
  enhanced_prompt?: string;
  negative_prompt?: string;
  llm_provider?: string;
  input_image_url?: string;
  images?: {
    original_url?: string;
    enhanced_url?: string;
  };
  outputs?: Array<{ style: string; url: string }>;
};

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";
const styles = ["Cinematic", "Anime", "Realistic"];

const withStyle = (prompt: string, style: string) => {
  if (style === "Anime") return `${prompt}, anime style, cel shading, expressive eyes`;
  if (style === "Realistic") return `${prompt}, photorealistic, natural light, detailed textures`;
  return `${prompt}, cinematic composition, dramatic lighting, movie still`;
};

export default function App() {
  const [prompt, setPrompt] = useState("");
  const [style, setStyle] = useState(styles[0]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<GenerateResponse | null>(null);
  const [promptBatchResults, setPromptBatchResults] = useState<PromptBatchResult[]>([]);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [styleResult, setStyleResult] = useState<StyleTransferResponse | null>(null);
  const [batchResult, setBatchResult] = useState<BatchStyleTransferResponse | null>(null);
  const [history, setHistory] = useState<PromptHistoryItem[]>([]);
  const [allHistory, setAllHistory] = useState<HistoryRecord[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  const canSubmit = useMemo(() => prompt.trim().length > 0 && !loading, [prompt, loading]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;

    setLoading(true);
    setError("");
    try {
      const styledPrompt = withStyle(prompt.trim(), style);
      const response = await fetch(`${API_BASE_URL}/generate/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: styledPrompt }),
      });
      if (!response.ok) {
        throw new Error(`Request failed with ${response.status}`);
      }
      const data = (await response.json()) as GenerateResponse;
      setResult(data);
      setPromptBatchResults([]);
      setHistory((prev) => [
        {
          id: `${Date.now()}`,
          prompt: styledPrompt,
          style,
          originalUrl: `${API_BASE_URL}${data.images.original_url}`,
          enhancedUrl: `${API_BASE_URL}${data.images.enhanced_url}`,
        },
        ...prev,
      ]);
      await loadHistory();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateAllPromptStyles = async () => {
    if (!prompt.trim() || loading) return;

    setLoading(true);
    setError("");
    try {
      const outputs = await Promise.all(
        styles.map(async (styleName) => {
          const styledPrompt = withStyle(prompt.trim(), styleName);
          const response = await fetch(`${API_BASE_URL}/generate/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ prompt: styledPrompt }),
          });
          if (!response.ok) {
            throw new Error(`Request failed with ${response.status} for ${styleName}`);
          }
          const data = (await response.json()) as GenerateResponse;
          return { style: styleName, data };
        })
      );

      setPromptBatchResults(outputs);
      setResult(null);
      await loadHistory();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const loadHistory = async () => {
    const response = await fetch(`${API_BASE_URL}/generate/history?limit=200`);
    if (!response.ok) {
      throw new Error(`History failed with ${response.status}`);
    }
    const data = (await response.json()) as { items: HistoryRecord[] };
    setAllHistory(data.items);
  };

  useEffect(() => {
    loadHistory().catch(() => undefined);
  }, []);

  const handleStyleTransfer = async (selectedStyle: string) => {
    if (!uploadFile || loading) return;

    setLoading(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("image", uploadFile);
      formData.append("style", selectedStyle.toLowerCase());
      formData.append("extra_prompt", "");

      const response = await fetch(`${API_BASE_URL}/generate/style-transfer`, {
        method: "POST",
        body: formData,
      });
      if (!response.ok) {
        throw new Error(`Style transfer failed with ${response.status}`);
      }
      const data = (await response.json()) as StyleTransferResponse;
      setStyleResult(data);
      setBatchResult(null);
      await loadHistory();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const handleBatchStyleTransfer = async () => {
    if (!uploadFile || loading) return;

    setLoading(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("image", uploadFile);
      formData.append("extra_prompt", "");

      const response = await fetch(`${API_BASE_URL}/generate/style-transfer/batch`, {
        method: "POST",
        body: formData,
      });
      if (!response.ok) {
        throw new Error(`Batch style transfer failed with ${response.status}`);
      }
      const data = (await response.json()) as BatchStyleTransferResponse;
      setBatchResult(data);
      setStyleResult(null);
      await loadHistory();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-black px-4 py-10">
      <div className="mx-auto max-w-6xl">
        <h1 className="text-3xl font-bold text-white md:text-5xl">
          AI Prompt Enhancer + Image Generator
        </h1>
        <p className="mt-3 text-slate-300">
          Enter a base idea, enhance it with LLM logic, and compare original vs enhanced outputs.
        </p>
        <button
          type="button"
          onClick={() => setShowHistory((prev) => !prev)}
          className="mt-4 rounded-xl bg-slate-700 px-4 py-2 text-sm font-semibold text-slate-100 hover:bg-slate-600"
        >
          {showHistory ? "Hide History" : "Show History"}
        </button>

        <form onSubmit={handleSubmit} className="mt-8 rounded-2xl border border-slate-700 bg-slate-900/70 p-5">
          <label className="mb-2 block text-sm text-slate-300">Prompt</label>
          <textarea
            className="min-h-24 w-full rounded-xl border border-slate-600 bg-slate-950 p-3 text-slate-100 outline-none focus:border-cyan-400"
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="A futuristic city floating above clouds..."
          />

          <div className="mt-4 flex flex-wrap gap-2">
            {styles.map((item) => (
              <button
                type="button"
                key={item}
                onClick={() => setStyle(item)}
                className={`rounded-full px-4 py-1.5 text-sm ${
                  style === item ? "bg-cyan-500 text-slate-950" : "bg-slate-800 text-slate-200"
                }`}
              >
                {item}
              </button>
            ))}
          </div>

          <button
            type="submit"
            disabled={!canSubmit}
            className="mt-5 rounded-xl bg-cyan-400 px-5 py-2 font-semibold text-slate-950 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Generating..." : "Generate"}
          </button>
          <button
            type="button"
            onClick={handleGenerateAllPromptStyles}
            disabled={!canSubmit}
            className="ml-3 mt-5 rounded-xl bg-emerald-400 px-5 py-2 font-semibold text-slate-950 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Generating..." : "Generate All 3 Styles"}
          </button>
          {error && <p className="mt-3 text-sm text-rose-300">{error}</p>}
        </form>

        <section className="mt-6 rounded-2xl border border-slate-700 bg-slate-900/70 p-5">
          <h2 className="text-lg font-semibold">Image Style Transfer</h2>
          <p className="mt-1 text-sm text-slate-300">
            Upload an image and convert it to {styles.map((item) => item.toLowerCase()).join(", ")}.
          </p>
          <input
            type="file"
            accept="image/*"
            className="mt-4 block w-full rounded-xl border border-slate-600 bg-slate-950 p-3 text-sm text-slate-200"
            onChange={(event) => setUploadFile(event.target.files?.[0] || null)}
          />
          <div className="mt-4 flex flex-wrap gap-3">
            {styles.map((item) => (
              <button
                key={`img-style-${item}`}
                type="button"
                onClick={() => handleStyleTransfer(item)}
                disabled={!uploadFile || loading}
                className="rounded-xl bg-fuchsia-400 px-5 py-2 font-semibold text-slate-950 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Generating..." : `Turn into ${item}`}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleBatchStyleTransfer}
            disabled={!uploadFile || loading}
            className="ml-3 mt-4 rounded-xl bg-violet-400 px-5 py-2 font-semibold text-slate-950 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Generating..." : "Generate All Styles"}
          </button>
        </section>

        {result && (
          <motion.section
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="mt-8 grid gap-5 md:grid-cols-2"
          >
            <article className="rounded-2xl border border-slate-700 bg-slate-900/60 p-4">
              <h2 className="text-lg font-semibold">Original Prompt Output</h2>
              <img
                className="mt-3 w-full rounded-xl border border-slate-700"
                src={`${API_BASE_URL}${result.images.original_url}`}
                alt="Original prompt result"
              />
            </article>
            <article className="rounded-2xl border border-emerald-600/60 bg-slate-900/60 p-4">
              <h2 className="text-lg font-semibold text-emerald-300">Enhanced Prompt Output</h2>
              <img
                className="mt-3 w-full rounded-xl border border-slate-700"
                src={`${API_BASE_URL}${result.images.enhanced_url}`}
                alt="Enhanced prompt result"
              />
            </article>
            <article className="rounded-2xl border border-slate-700 bg-slate-900/60 p-4 md:col-span-2">
              <p className="text-sm text-slate-400">LLM: {result.llm_provider}</p>
              <p className="mt-2 text-sm text-slate-300">Enhanced prompt: {result.enhanced_prompt}</p>
              <p className="mt-2 text-sm text-slate-300">Negative prompt: {result.negative_prompt}</p>
            </article>
          </motion.section>
        )}

        {promptBatchResults.length > 0 && (
          <motion.section
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="mt-8 rounded-2xl border border-emerald-600/60 bg-slate-900/60 p-4"
          >
            <h2 className="text-lg font-semibold text-emerald-300">Prompt Batch Outputs</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {promptBatchResults.map((item) => (
                <article key={`prompt-batch-${item.style}`} className="rounded-xl border border-slate-700 bg-slate-950/70 p-3">
                  <p className="text-sm font-semibold text-slate-100">{item.style}</p>
                  <img
                    className="mt-2 w-full rounded-lg border border-slate-700"
                    src={`${API_BASE_URL}${item.data.images.enhanced_url}`}
                    alt={`${item.style} prompt output`}
                  />
                </article>
              ))}
            </div>
          </motion.section>
        )}

        {styleResult && (
          <motion.section
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="mt-8 grid gap-5 md:grid-cols-2"
          >
            <article className="rounded-2xl border border-slate-700 bg-slate-900/60 p-4">
              <h2 className="text-lg font-semibold">Uploaded Image</h2>
              <img
                className="mt-3 w-full rounded-xl border border-slate-700"
                src={`${API_BASE_URL}${styleResult.input_image_url}`}
                alt="Uploaded input"
              />
            </article>
            <article className="rounded-2xl border border-fuchsia-600/60 bg-slate-900/60 p-4">
              <h2 className="text-lg font-semibold text-fuchsia-300">
                Stylized ({styleResult.style})
              </h2>
              <img
                className="mt-3 w-full rounded-xl border border-slate-700"
                src={`${API_BASE_URL}${styleResult.styled_image_url}`}
                alt="Stylized output"
              />
            </article>
          </motion.section>
        )}

        {batchResult && (
          <motion.section
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="mt-8 rounded-2xl border border-violet-600/60 bg-slate-900/60 p-4"
          >
            <h2 className="text-lg font-semibold text-violet-300">Batch Style Outputs</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {batchResult.outputs.map((item) => (
                <article key={item.style} className="rounded-xl border border-slate-700 bg-slate-950/70 p-3">
                  <p className="text-sm font-semibold capitalize text-slate-200">{item.style}</p>
                  <img
                    className="mt-2 w-full rounded-lg border border-slate-700"
                    src={`${API_BASE_URL}${item.styled_image_url}`}
                    alt={`${item.style} style output`}
                  />
                </article>
              ))}
            </div>
          </motion.section>
        )}

        {history.length > 0 && (
          <section className="mt-10">
            <h3 className="text-xl font-semibold">Prompt History</h3>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {history.slice(0, 6).map((item) => (
                <article key={item.id} className="rounded-xl border border-slate-700 bg-slate-900/60 p-3">
                  <p className="text-sm text-slate-300">{item.prompt}</p>
                  <p className="mt-1 text-xs text-cyan-300">{item.style}</p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <img className="rounded-lg" src={item.originalUrl} alt="Original history output" />
                    <img className="rounded-lg" src={item.enhancedUrl} alt="Enhanced history output" />
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {showHistory && allHistory.length > 0 && (
          <section className="mt-10">
            <h3 className="text-xl font-semibold">All Previous Outputs (Persistent)</h3>
            <div className="mt-4 grid gap-4">
              {allHistory.slice(0, 20).map((item, index) => (
                <article key={`${item.timestamp}-${index}`} className="rounded-xl border border-slate-700 bg-slate-900/60 p-3">
                  <p className="text-xs text-slate-400">
                    {item.type} | {new Date(item.timestamp).toLocaleString()}
                  </p>
                  {item.original_prompt && <p className="mt-2 text-sm text-slate-200">{item.original_prompt}</p>}
                  {item.images?.enhanced_url && (
                    <img
                      className="mt-2 max-h-64 rounded-lg border border-slate-700"
                      src={`${API_BASE_URL}${item.images.enhanced_url}`}
                      alt="History enhanced output"
                    />
                  )}
                  {item.outputs && item.outputs.length > 0 && (
                    <div className="mt-3 grid gap-2 md:grid-cols-3">
                      {item.outputs.map((output) => (
                        <div key={`${item.timestamp}-${output.style}`} className="rounded-lg border border-slate-700 p-2">
                          <p className="text-xs capitalize text-slate-300">{output.style}</p>
                          <img
                            className="mt-1 rounded-lg"
                            src={`${API_BASE_URL}${output.url}`}
                            alt={`${output.style} history output`}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
