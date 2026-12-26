**Yes. Use `tokenizers = "=1.0.1"` for voyagedown.** I compiled it, built a napi-rs addon, and tested it against your actual documents and Slipstream's existing Python-generated fixture.

**Zero discrepancies across all 102 inputs.**

## 1. Verified token counts

I reproduced your `voyage-tokenize.ts` extraction logic using `@d0paminedriven/pdfdown@0.27.0`, including your nonempty page filter.

| Document | Inputs | Python 0.23.2 | Rust 1.0.1 | Difference |
|---|---:|---:|---:|---:|
| Part I | 33 | 45,351 | 45,351 | 0 |
| Part II | 31 | 23,766 | 23,766 | 0 |
| Part III | 38 | 40,368 | 40,368 | 0 |
| **Total** | **102** | **109,485** | **109,485** | **0** |

Every individual count matched your [existing text-tokens.json fixture](https://github.com/DopamineDriven/slipstream/blob/main/apps/ws-server/src/test/voyage/__out__/text-tokens.json).

I also tested the Markdown files independently.

| Markdown | Python | Rust |
|---|---:|---:|
| Part I | 29,074 | 29,074 |
| Part II | 17,216 | 17,216 |
| Part III | 32,336 | 32,336 |
| **Total** | **78,626** | **78,626** |

Additionally, I tested 31,278 generated inputs covering Unicode, multilingual text, special tokens, whitespace, source code and oversized inputs. **Every token ID matched**, as did every count.

Your saved Voyage API billing test of 29,703 tokens also reproduced exactly.

## 2. The Cargo dependency you want

```toml
[workspace.dependencies]
tokenizers = { version = "=1.0.1", default-features = false, features = ["bpe", "convert", "normalizers"] }
```

That's it.

| Feature | Required | Reason |
|---|---|---|
| `bpe` | Yes | Voyage's tokenizer model |
| `convert` | Yes | Voyage ships legacy `1.0` JSON |
| `normalizers` | Yes | Voyage uses NFC normalization |
| `regex` | No | Built-in splitter handles Voyage's pattern |
| `parallelism` | No | Optional Rayon-based parallelism |
| `serialize` | No | You're only reading configurations |
| `http` | No | You're supplying the bytes |

The 1.0 release introduced a substantially redesigned inference engine. Its built-in pre-tokenizers eliminate the need for the optional `fancy-regex` fallback here. [Rust](https://docs.rs/tokenizers/latest/tokenizers/?utm_source=chatgpt.com)

I verified that the resulting dependency tree contains neither Oniguruma, fancy-regex, Rayon nor hf-hub.

## 3. The Rust implementation

This is the counting function I compiled and tested.

```rust
use tokenizers::{EncodeOptions, Tokenizer};

pub fn count_tokens(
    tokenizer: &Tokenizer,
    texts: &[String],
) -> tokenizers::Result<Vec<usize>> {
    let options = EncodeOptions::default().without_truncation();
    let mut tokens = Vec::new();
    let mut counts = Vec::with_capacity(texts.len());

    for text in texts {
        tokens.clear();
        tokenizer.encode_into(text, &options, &mut tokens)?;
        counts.push(tokens.len());
    }

    Ok(counts)
}
```

Initialize the tokenizer once in your napi class constructor.

```rust
let tokenizer = tokenizers::from_bytes(&bytes)?;
```

There are three particularly nice changes in 1.0.1 for your use case.

- `tokenizers::from_bytes()` handles legacy JSON conversion automatically.
- `EncodeOptions` lets you disable truncation per call while retaining the default special-token behavior.
- `encode_into()` lets you reuse the same allocation across inputs and avoid constructing full `Encoding` objects. [Rust](https://docs.rs/tokenizers/latest/tokenizers/fn.from_bytes.html?utm_source=chatgpt.com)

That last one is particularly attractive for voyagedown.

## 4. Your assetdown targets work

I used your workspace's Rust and napi-rs versions for the binding tests.

```toml
rust-version = "1.100.0"

napi = { version = "3.16.2", features = ["napi10"] }
napi-derive = "3.7.1"
napi-build = "2.6.0"
```

| Target | Compiled | Executed | Count parity |
|---|---|---|---|
| Linux x64 native Node | ✅ | ✅ | 100% |
| `wasm32-wasip1` | ✅ | ✅ | 100% |
| `wasm32-wasip1-threads` | ✅ | ✅ | 100% |

Both WASI bindings ran through their generated napi-rs loaders under Node 24. I haven't tested macOS, Windows or browser execution.

I also independently downloaded all three Voyage tokenizer configurations. They are **byte-identical**, each weighing 7,031,645 bytes.

```text
SHA-256
c0382117ea329cdf097041132f6d735924b697924d6f6fc3945713e96ce87539
```

One tokenizer instance can serve all three models' text-counting paths.

## 5. An unexpected finding about pdfdown

This might interest you just as much.

| Input representation | Tokens |
|---|---:|
| PDF structured text | 109,485 |
| Markdown | 78,626 |
| PDF structured text with newlines replaced by spaces | 75,263 |

Your extracted PDF text contains **34,439 newline characters**, compared with 5,102 in the Markdown files.

Part I alone contains 16,879 newlines and just 135 ordinary spaces in the structured text.

Replacing newlines with spaces experimentally reduced token consumption by **31.3%**. I'd investigate word and line reconstruction in `structuredTextAsync()` before applying any blanket normalization, since genuine paragraph boundaries carry semantic information.

That's potentially a meaningful embedding-cost and context-utilization improvement.

---

**My recommendation is to proceed directly with 1.0.1.** The text-counting portion of your Python bridge can be eliminated with confidence. The multimodal pixel and video accounting remains a separate implementation task.

No repository changes were made. All testing was performed in an isolated workspace.
