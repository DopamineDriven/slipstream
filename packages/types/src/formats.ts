export const imgMimeSupportByProvider = {
  meta: ["image/jpeg", "image/png", "image/webp", "image/gif", "image/x-icon"],
  grok: ["image/jpeg", "image/png", "image/webp"],
  /**
   * only non-animated gifs
   */
  openai: ["image/jpeg", "image/png", "image/webp", "image/gif"],
  vercel: ["image/jpeg", "image/png", "image/webp", "image/svg", "image/gif"],
  /**
   * https://ai.google.dev/gemini-api/docs/image-understanding#supported-formats (image/bmp is external urls, b64, or fetching only)
   */
  gemini: [
    "image/png",
    "image/jpeg",
    "image/jpg",
    "image/webp",
    "image/heic",
    "image/heif",
    "image/gif",
    "image/avif"
  ],
  anthropic: ["image/jpeg", "image/png", "image/webp", "image/gif"],
  mistral: ["image/jpeg", "image/png", "image/webp", "image/gif"],
  cohere: ["image/jpeg", "image/png", "image/webp", "image/gif"],
  /**
   * https://platform.kimi.ai/docs/guide/use-kimi-vision-model#images
   */
  moonshotai: [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "image/bmp",
    "image/heic",
    "image/heif"
  ],
  deepseek: ["image/jpeg", "image/png", "image/webp"],
  zai: ["image/jpeg", "image/png", "image/webp"],
  alibaba: ["image/jpeg", "image/png", "image/webp"],
  minimax: ["image/jpeg", "image/png", "image/webp"],
  sakana: ["image/jpeg", "image/png", "image/webp"]
} as const;

export const docMimeSupportByProvider = {
  meta: [
    "application/pdf",
    "text/plain",
    "application/json",
    "application/jsonl"
  ],
  /**
   * any other UTF-8 text; the full Collections list is longer and marked non-exhaustive
   *
   * https://docs.x.ai/developers/files/collections#supported-mime-types
   */
  grok: [
    "application/csv",
    "application/dart",
    "application/ecmascript",
    "application/epub",
    "application/epub+zip",
    "application/json",
    "application/ms-java",
    "application/msword",
    "application/pdf",
    "application/typescript",
    "application/vnd.adobe.pdf",
    "application/vnd.curl",
    "application/vnd.dart",
    "application/vnd.jupyter",
    "application/vnd.ms-excel",
    "application/vnd.ms-outlook",
    "application/vnd.oasis.opendocument.text",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/vnd.openxmlformats-officedocument.presentationml.slide",
    "application/vnd.openxmlformats-officedocument.presentationml.slideshow",
    "application/vnd.openxmlformats-officedocument.presentationml.template",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.template",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/x-csh",
    "application/x-epub+zip",
    "application/x-hwp",
    "application/x-hwp-v5",
    "application/x-latex",
    "application/x-pdf",
    "application/x-php",
    "application/x-powershell",
    "application/x-sh",
    "application/x-shellscript",
    "application/x-tex",
    "application/x-zsh",
    "application/xhtml",
    "application/xml",
    "application/zip",
    "text/cache-manifest",
    "text/calendar",
    "text/css",
    "text/csv",
    "text/html",
    "text/javascript",
    "text/jsx",
    "text/markdown",
    "text/n3",
    "text/php",
    "text/plain",
    "text/rtf",
    "text/tab-separated-values",
    "text/troff",
    "text/tsv",
    "text/tsx",
    "text/turtle",
    "text/uri-list",
    "text/vcard",
    "text/vtt",
    "text/x-asm",
    "text/x-bibtex",
    "text/x-c",
    "text/x-c++hdr",
    "text/x-c++src",
    "text/x-chdr",
    "text/x-coffeescript",
    "text/x-csh",
    "text/x-csharp",
    "text/x-csrc",
    "text/x-d",
    "text/x-diff",
    "text/x-emacs-lisp",
    "text/x-erlang",
    "text/x-go",
    "text/x-haskell",
    "text/x-java",
    "text/x-java-properties",
    "text/x-java-source",
    "text/x-kotlin",
    "text/x-lisp",
    "text/x-lua",
    "text/x-objcsrc",
    "text/x-pascal",
    "text/x-perl",
    "text/x-perl-script",
    "text/x-python",
    "text/x-python-script",
    "text/x-r-markdown",
    "text/x-rst",
    "text/x-ruby-script",
    "text/x-rust",
    "text/x-sass",
    "text/x-scala",
    "text/x-scheme",
    "text/x-script.python",
    "text/x-scss",
    "text/x-sh",
    "text/x-sql",
    "text/x-swift",
    "text/x-tcl",
    "text/x-tex",
    "text/x-vbasic",
    "text/x-vcalendar",
    "text/xml",
    "text/xml-dtd",
    "text/yaml"
  ],
  openai: [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-excel",
    "text/csv",
    "application/csv",
    "text/tsv",
    "text/x-iif",
    "application/x-iif",
    "application/vnd.google-apps.spreadsheet",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/msword",
    "application/rtf",
    "text/rtf",
    "application/vnd.oasis.opendocument.text",
    "application/vnd.apple.pages",
    "application/vnd.google-apps.document",
    "application/vnd.apple.iwork",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/vnd.ms-powerpoint",
    "application/vnd.apple.keynote",
    "application/vnd.google-apps.presentation",
    "application/javascript",
    "application/typescript",
    "text/xml",
    "text/x-shellscript",
    "text/x-rst",
    "text/x-makefile",
    "text/x-lisp",
    "text/x-asm",
    "text/vbscript",
    "text/css",
    "message/rfc822",
    "application/x-sql",
    "application/x-scala",
    "application/x-rust",
    "application/x-powershell",
    "text/x-diff",
    "text/x-patch",
    "application/x-patch",
    "text/plain",
    "text/markdown",
    "text/x-java",
    "text/x-script.python",
    "text/x-python",
    "text/x-c",
    "text/x-c++",
    "text/x-golang",
    "text/html",
    "text/x-php",
    "application/x-php",
    "application/x-httpd-php",
    "application/x-httpd-php-source",
    "text/x-ruby",
    "text/x-sh",
    "text/x-bash",
    "application/x-bash",
    "text/x-zsh",
    "text/x-tex",
    "text/x-csharp",
    "application/json",
    "text/x-typescript",
    "text/javascript",
    "text/x-go",
    "text/x-rust",
    "text/x-scala",
    "text/x-kotlin",
    "text/x-swift",
    "text/x-lua",
    "text/x-r",
    "text/x-R",
    "text/x-julia",
    "text/x-perl",
    "text/x-objectivec",
    "text/x-objectivec++",
    "text/x-erlang",
    "text/x-elixir",
    "text/x-haskell",
    "text/x-clojure",
    "text/x-groovy",
    "text/x-dart",
    "text/x-awk",
    "application/x-awk",
    "text/jsx",
    "text/tsx",
    "text/x-handlebars",
    "text/x-mustache",
    "text/x-ejs",
    "text/x-jinja2",
    "text/x-liquid",
    "text/x-erb",
    "text/x-twig",
    "text/x-pug",
    "text/x-jade",
    "text/x-tmpl",
    "text/x-cmake",
    "text/x-dockerfile",
    "text/x-gradle",
    "text/x-ini",
    "text/x-properties",
    "text/x-protobuf",
    "application/x-protobuf",
    "text/x-sql",
    "text/x-sass",
    "text/x-scss",
    "text/x-less",
    "text/x-hcl",
    "text/x-terraform",
    "application/x-terraform",
    "text/x-toml",
    "application/x-toml",
    "application/graphql",
    "application/x-graphql",
    "text/x-graphql",
    "application/x-ndjson",
    "application/json5",
    "application/x-json5",
    "text/x-yaml",
    "application/toml",
    "application/x-yaml",
    "application/yaml",
    "text/x-astro",
    "text/srt",
    "application/x-subrip",
    "text/x-subrip",
    "text/vtt",
    "text/x-vcard",
    "text/calendar"
  ],
  vercel: ["application/pdf"],
  mistral: [
    "application/pdf", // .pdf
    "application/msword", // .doc
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document", // .docx
    "application/vnd.ms-powerpoint", // .ppt
    "application/vnd.openxmlformats-officedocument.presentationml.presentation", // .pptx
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", // .xlsx
    "text/csv", // .csv
    "text/plain", // .txt
    "application/epub+zip", // .epub
    "application/x-fictionbook+xml", // .fb2
    "application/rtf", // .rtf
    "text/rtf",
    "application/vnd.oasis.opendocument.text", // .odt
    "application/xml", // .xml
    "text/xml",
    "text/x-bibtex", // .bib
    "application/x-bibtex",
    "application/x-bibtex-text-file", // Apache Tika's BibTeX mapping
    "application/x-ipynb+json", // .ipynb
    "application/x-tex", // .tex
    "text/x-tex",
    "text/x-opml", // .opml
    "text/troff", // .1, .man
    "application/x-troff-man"
  ],
  cohere: ["application/pdf", "application/vnd.ms-powerpoint"],
  /**upload with purpose: "file-extract" */
  moonshotai: [
    "application/pdf", // .pdf
    "application/msword", // .doc, .dot
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document", // .docx
    "application/vnd.ms-excel", // .xls
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", // .xlsx
    "application/vnd.ms-powerpoint", // .ppt
    "application/vnd.openxmlformats-officedocument.presentationml.presentation", // .pptx
    "application/epub+zip", // .epub
    "application/x-mobipocket-ebook", // .mobi
    "text/plain", // .txt, .log, .ini, .conf; generic source text
    "text/csv", // .csv
    "text/markdown", // .md
    "text/html", // .html
    "application/json", // .json
    "application/yaml", // .yaml, .yml
    "application/x-yaml",
    "text/yaml",
    "text/x-yaml",
    "text/x-ini", // .ini
    "text/x-go", // .go
    "text/x-c", // .c, .h; some detectors also use this for C++
    "text/x-csrc", // .c
    "text/x-chdr", // .h
    "text/x-c++src", // .cpp, .cxx, .cc
    "text/x-csharp", // .cs
    "text/x-java-source", // .java
    "text/x-java",
    "text/javascript", // .js
    "application/javascript",
    "text/typescript", // .ts
    "text/x-typescript",
    "application/typescript",
    "text/tsx", // .tsx
    "text/css", // .css
    "text/x-jsp", // .jsp
    "application/x-jsp",
    "text/asp", // .asp
    "application/x-httpd-php", // .php
    "text/x-php",
    "text/x-python" // .py, .py3
  ],
  /**
   * 🌚
   */
  deepseek: [],
  /**
   * glm-5.3-flashx and glm-5.3-flash only
   */
  zai: [
    "application/pdf", // .pdf
    "text/plain", // .txt
    "application/msword", // .doc
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document", // .docx
    "application/jsonl", // .jsonl
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", // .xlsx
    "application/vnd.openxmlformats-officedocument.presentationml.presentation" // .pptx
  ],

  alibaba: [
    "application/pdf", // .pdf
    "text/plain", // .txt
    "text/markdown", // .md
    "application/msword", // .doc
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document", // .docx
    "application/vnd.ms-excel", // .xls
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", // .xlsx
    "application/vnd.ms-powerpoint", // .ppt
    "application/vnd.openxmlformats-officedocument.presentationml.presentation", // .pptx
    "text/csv", // .csv
    "application/json", // .json
    "application/epub+zip", // .epub
    "application/x-mobipocket-ebook" // .mobi
  ],
  minimax: ["application/pdf"],
  /**
   * Explicitly documented for Namazu
   * Fugu's document format support is not established by this list.
   */
  sakana: [
    "application/pdf", // .pdf
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document", // .docx
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", // .xlsx
    "text/csv" // .csv
  ],
  /**
   * https://ai.google.dev/gemini-api/docs/document-processing#technical-details
   */
  gemini: [
    "application/pdf",
    "text/plain",
    "text/html",
    "text/css",
    "text/xml",
    "text/csv",
    "text/markdown",
    "text/rtf",
    "text/javascript",
    "text/x-typescript",
    "text/x-python",
    "application/json",
    "application/rtf",
    "application/x-javascript",
    "application/x-typescript",
    "application/x-python-code",
    "application/x-ipynb+json"
  ],
  anthropic: ["application/pdf", "text/plain"]
} as const;

export const audioMimeSupportByProvider = {
  meta: ["audio/wav", "audio/mpeg"],
  grok: [],
  openai: [],
  vercel: [],
  mistral: [],
  cohere: [],
  moonshotai: [],
  deepseek: [],
  zai: [],
  alibaba: [],
  minimax: [],
  sakana: [],
  /**
   * https://ai.google.dev/gemini-api/docs/audio#supported-formats
   */
  gemini: [
    "audio/wav",
    "audio/mp3",
    "audio/mpeg",
    "audio/aiff",
    "audio/aac",
    "audio/ogg",
    "audio/flac",
    "audio/m4a",
    "audio/l16",
    "audio/opus",
    "audio/alaw",
    "audio/mulaw",
    "audio/webm"
  ],
  anthropic: []
} as const;

export const videoMimeSupportByProvider = {
  meta: ["video/mp4"],
  grok: ["video/mp4"],
  mistral: [],
  cohere: [],
  openai: ["video/mp4"],
  vercel: ["video/mp4", "video/mov", "video/avi", "video/webm"],
  /**
   * https://ai.google.dev/gemini-api/docs/video-understanding
   */
  gemini: [
    "video/mp4",
    "video/mpeg",
    "video/mov",
    "video/avi",
    "video/x-flv",
    "video/mpg",
    "video/webm",
    "video/wmv",
    "video/3gpp"
  ],
  /**
   * https://platform.kimi.ai/docs/guide/use-kimi-vision-model#videos
   */
  moonshotai: [
    "video/mpeg",
    "video/mp4",
    "video/mov",
    "video/avi",
    "video/x-flv",
    "video/mpg",
    "video/webm",
    "video/wmv",
    "video/3gpp"
  ],
  deepseek: [],
  zai: ["video/mp4", "video/mkv", "video/mov"],
  anthropic: [],
  alibaba: [],
  minimax: [],
  sakana: []
} as const;
