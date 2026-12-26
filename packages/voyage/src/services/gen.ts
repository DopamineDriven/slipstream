import { Fs } from "@d0paminedriven/fs";

const fs = new Fs(process.cwd());

if (process.argv[3] === "voyage-gen") {
  const targets = [
    ["tokenizer", "voyage-context-4"],
    ["client_config", "voyage-multimodal-3.5"]
  ] as const;

  for (const [t, model] of targets) {
    await fs.fetchRemoteWriteLocalLargeFiles(
      `https://huggingface.co/MongoDB/${model}/resolve/main/${t}.json`,
      `src/tokenizers/${t}`,
      true,
      true
    );
  }
}
