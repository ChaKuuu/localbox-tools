(function () {
  "use strict";

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      Object.entries(attrs).forEach(([k, v]) => {
        if (k === "class") node.className = v;
        else if (k === "html") node.innerHTML = v;
        else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v);
      });
    }
    if (children) {
      (Array.isArray(children) ? children : [children]).forEach((c) => {
        if (typeof c === "string") node.appendChild(document.createTextNode(c));
        else if (c) node.appendChild(c);
      });
    }
    return node;
  }

  function copyText(text, statusEl) {
    if (!text) return;
    navigator.clipboard.writeText(text).then(
      () => { if (statusEl) { statusEl.className = "status-bar status-ok"; statusEl.textContent = "Copied to clipboard."; } },
      () => { if (statusEl) { statusEl.className = "status-bar status-err"; statusEl.textContent = "Copy failed. Please select and copy manually."; } }
    );
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / 1048576).toFixed(2) + " MB";
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  // 1. Image Convert / Compress / Resize Engine
  function mountImageEngine(root, cfg) {
    const targetMime = cfg.targetMime || "image/png";
    const targetExt = cfg.targetExt || "png";
    let currentFile = null;
    let currentImg = null;
    let outputBlob = null;

    const fileInput = el("input", { type: "file", accept: cfg.accept || "image/*", style: "display:none" });
    const dropzone = el("div", { class: "dropzone" }, [
      el("div", { style: "font-weight:700;font-size:1.05rem;margin-bottom:6px" }, "Drop an image here or click to choose"),
      el("div", { style: "color:#64748b;font-size:0.88rem" }, "Processed 100% locally in your browser — zero uploads"),
    ]);
    dropzone.addEventListener("click", () => fileInput.click());
    dropzone.addEventListener("dragover", (e) => { e.preventDefault(); dropzone.classList.add("dragover"); });
    dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
    dropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      dropzone.classList.remove("dragover");
      if (e.dataTransfer.files && e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]);
    });
    fileInput.addEventListener("change", () => { if (fileInput.files[0]) loadFile(fileInput.files[0]); });

    const controls = el("div", { class: "controls-row" });
    let qualityInput = null;
    let qualityVal = null;
    if (cfg.showQuality) {
      const defQ = Math.round((cfg.defaultQuality || 0.88) * 100);
      qualityVal = el("span", { style: "font-weight:700" }, defQ + "%");
      qualityInput = el("input", { type: "range", min: "10", max: "100", value: String(defQ) });
      qualityInput.addEventListener("input", () => { qualityVal.textContent = qualityInput.value + "%"; if (currentImg) processImage(); });
      controls.appendChild(el("label", { style: "display:flex;align-items:center;gap:8px;font-size:0.9rem" }, ["Quality:", qualityInput, qualityVal]));
    }

    let widthInput = null;
    let heightInput = null;
    if (cfg.showResize) {
      widthInput = el("input", { class: "field field-inline", type: "number", placeholder: "Width (px)" });
      heightInput = el("input", { class: "field field-inline", type: "number", placeholder: "Height (px)" });
      widthInput.addEventListener("change", () => { if (currentImg) processImage(); });
      heightInput.addEventListener("change", () => { if (currentImg) processImage(); });
      controls.appendChild(el("label", { style: "display:flex;align-items:center;gap:6px;font-size:0.9rem" }, ["W:", widthInput]));
      controls.appendChild(el("label", { style: "display:flex;align-items:center;gap:6px;font-size:0.9rem" }, ["H:", heightInput]));
    }

    const downloadBtn = el("button", { class: "btn btn-primary", disabled: "true", onclick: () => {
      if (!outputBlob || !currentFile) return;
      const base = currentFile.name.replace(/\.[^.]+$/, "");
      downloadBlob(outputBlob, base + "." + targetExt);
    }}, "Download ." + targetExt.toUpperCase());
    controls.appendChild(downloadBtn);

    const status = el("div", { class: "status-bar" }, "Waiting for image...");
    const preview = el("img", { style: "max-width:100%;max-height:320px;margin-top:14px;border-radius:8px;display:none;border:1px solid #e2e8f0" });

    function loadFile(file) {
      currentFile = file;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          currentImg = img;
          if (widthInput && !widthInput.value) widthInput.value = String(img.naturalWidth || 800);
          if (heightInput && !heightInput.value) heightInput.value = String(img.naturalHeight || 800);
          processImage();
        };
        img.onerror = () => { status.className = "status-bar status-err"; status.textContent = "Could not decode this image file."; };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    }

    function processImage() {
      if (!currentImg) return;
      const natW = currentImg.naturalWidth || 800;
      const natH = currentImg.naturalHeight || 800;
      let w = natW, h = natH;
      if (widthInput && heightInput) {
        const reqW = parseInt(widthInput.value, 10);
        const reqH = parseInt(heightInput.value, 10);
        if (reqW > 0 && reqH > 0) { w = reqW; h = reqH; }
        else if (reqW > 0) { w = reqW; h = Math.max(1, Math.round(natH * (reqW / natW))); }
        else if (reqH > 0) { h = reqH; w = Math.max(1, Math.round(natW * (reqH / natH))); }
      }
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (targetMime === "image/jpeg") {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(currentImg, 0, 0, w, h);
      const q = qualityInput ? parseInt(qualityInput.value, 10) / 100 : 0.92;
      canvas.toBlob((blob) => {
        if (!blob) { status.className = "status-bar status-err"; status.textContent = "Browser failed to encode target format."; return; }
        outputBlob = blob;
        downloadBtn.removeAttribute("disabled");
        const saved = currentFile.size > 0 ? Math.round((1 - blob.size / currentFile.size) * 100) : 0;
        status.className = "status-bar status-ok";
        status.textContent = `Ready (${w}×${h}): ${formatBytes(currentFile.size)} → ${formatBytes(blob.size)} (${saved >= 0 ? "-" + saved + "%" : "+" + Math.abs(saved) + "%"})`;
        preview.src = URL.createObjectURL(blob);
        preview.style.display = "block";
      }, targetMime, q);
    }

    root.append(fileInput, dropzone, controls, status, preview);
  }

  // 2. JSON Formatter
  function mountJsonFormatter(root) {
    const input = el("textarea", { class: "code-box", placeholder: '{"hello":"world","items":[1,2,3]}' });
    const output = el("textarea", { class: "code-box", readonly: "true", placeholder: "Formatted JSON will appear here..." });
    const status = el("div", { class: "status-bar" }, "Paste JSON to format or validate.");
    function run(indent) {
      try {
        const parsed = JSON.parse(input.value);
        output.value = JSON.stringify(parsed, null, indent);
        status.className = "status-bar status-ok";
        status.textContent = "Valid JSON (" + output.value.length + " chars).";
      } catch (e) {
        status.className = "status-bar status-err";
        status.textContent = "Invalid JSON: " + e.message;
      }
    }
    const bar = el("div", { class: "controls-row" }, [
      el("button", { class: "btn btn-primary", onclick: () => run(2) }, "Format (2 spaces)"),
      el("button", { class: "btn", onclick: () => run(4) }, "Format (4 spaces)"),
      el("button", { class: "btn", onclick: () => run(0) }, "Minify JSON"),
      el("button", { class: "btn", onclick: () => copyText(output.value, status) }, "Copy Output"),
    ]);
    root.append(el("div", { class: "split-grid" }, [input, output]), bar, status);
  }

  // 3. JSON to CSV
  function mountJsonToCsv(root) {
    const input = el("textarea", { class: "code-box", placeholder: '[{"name":"Alice","role":"Engineer"},{"name":"Bob","role":"Designer"}]' });
    const output = el("textarea", { class: "code-box", readonly: "true", placeholder: "CSV output..." });
    const status = el("div", { class: "status-bar" }, "Paste a JSON array of objects.");
    function escCsv(val) {
      const s = val === null || val === undefined ? "" : (typeof val === "object" ? JSON.stringify(val) : String(val));
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }
    function convert() {
      try {
        const arr = JSON.parse(input.value);
        if (!Array.isArray(arr) || !arr.length) throw new Error("Expected a non-empty JSON array.");
        const keys = Array.from(arr.reduce((set, row) => {
          if (row && typeof row === "object") Object.keys(row).forEach((k) => set.add(k));
          return set;
        }, new Set()));
        const rows = [keys.map(escCsv).join(",")];
        arr.forEach((row) => rows.push(keys.map((k) => escCsv(row ? row[k] : "")).join(",")));
        output.value = rows.join("\n");
        status.className = "status-bar status-ok";
        status.textContent = `Converted ${arr.length} rows × ${keys.length} columns.`;
      } catch (e) {
        status.className = "status-bar status-err";
        status.textContent = "Error: " + e.message;
      }
    }
    const bar = el("div", { class: "controls-row" }, [
      el("button", { class: "btn btn-primary", onclick: convert }, "Convert to CSV"),
      el("button", { class: "btn", onclick: () => copyText(output.value, status) }, "Copy CSV"),
      el("button", { class: "btn", onclick: () => { if (output.value) downloadBlob(new Blob([output.value], { type: "text/csv;charset=utf-8" }), "converted.csv"); } }, "Download .csv"),
    ]);
    root.append(el("div", { class: "split-grid" }, [input, output]), bar, status);
  }

  // 4. CSV to JSON
  function mountCsvToJson(root) {
    const input = el("textarea", { class: "code-box", placeholder: 'name,role\nAlice,Engineer\nBob,"Product, Lead"' });
    const output = el("textarea", { class: "code-box", readonly: "true", placeholder: "JSON output..." });
    const status = el("div", { class: "status-bar" }, "Paste CSV with a header row.");
    function parseCsv(text) {
      const rows = [];
      let row = [], cur = "", inQ = false;
      for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (inQ) {
          if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
          else if (c === '"') inQ = false;
          else cur += c;
        } else {
          if (c === '"') inQ = true;
          else if (c === ",") { row.push(cur); cur = ""; }
          else if (c === "\n" || c === "\r") {
            if (c === "\r" && text[i + 1] === "\n") i++;
            row.push(cur); cur = "";
            if (row.some((cell) => cell !== "")) rows.push(row);
            row = [];
          } else cur += c;
        }
      }
      row.push(cur);
      if (row.some((cell) => cell !== "")) rows.push(row);
      return rows;
    }
    function convert() {
      const rows = parseCsv(input.value.trim());
      if (rows.length < 2) { status.className = "status-bar status-err"; status.textContent = "Need at least 1 header row and 1 data row."; return; }
      const headers = rows[0];
      const data = rows.slice(1).map((r) => {
        const obj = {};
        headers.forEach((h, idx) => { obj[h.trim()] = r[idx] !== undefined ? r[idx] : ""; });
        return obj;
      });
      output.value = JSON.stringify(data, null, 2);
      status.className = "status-bar status-ok";
      status.textContent = `Parsed ${data.length} records.`;
    }
    const bar = el("div", { class: "controls-row" }, [
      el("button", { class: "btn btn-primary", onclick: convert }, "Convert to JSON"),
      el("button", { class: "btn", onclick: () => copyText(output.value, status) }, "Copy JSON"),
    ]);
    root.append(el("div", { class: "split-grid" }, [input, output]), bar, status);
  }

  // 5. Base64
  function mountBase64(root) {
    const input = el("textarea", { class: "code-box", placeholder: "Enter plain text or Base64..." });
    const output = el("textarea", { class: "code-box", readonly: "true", placeholder: "Result..." });
    const status = el("div", { class: "status-bar" }, "Full UTF-8 Base64 codec ready.");
    const enc = () => {
      try {
        const bytes = new TextEncoder().encode(input.value);
        let bin = "";
        bytes.forEach((b) => { bin += String.fromCharCode(b); });
        output.value = btoa(bin);
        status.className = "status-bar status-ok"; status.textContent = "Encoded to Base64.";
      } catch (e) { status.className = "status-bar status-err"; status.textContent = e.message; }
    };
    const dec = () => {
      try {
        const bin = atob(input.value.trim());
        const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
        output.value = new TextDecoder().decode(bytes);
        status.className = "status-bar status-ok"; status.textContent = "Decoded from Base64.";
      } catch (e) { status.className = "status-bar status-err"; status.textContent = "Invalid Base64 string."; }
    };
    root.append(
      el("div", { class: "split-grid" }, [input, output]),
      el("div", { class: "controls-row" }, [
        el("button", { class: "btn btn-primary", onclick: enc }, "Encode → Base64"),
        el("button", { class: "btn", onclick: dec }, "Decode → Text"),
        el("button", { class: "btn", onclick: () => copyText(output.value, status) }, "Copy Result"),
      ]),
      status
    );
  }

  // 6. URL Codec
  function mountUrlCodec(root) {
    const input = el("textarea", { class: "code-box", placeholder: "Enter URL or query text..." });
    const output = el("textarea", { class: "code-box", readonly: "true", placeholder: "Result..." });
    const status = el("div", { class: "status-bar" }, "Ready.");
    root.append(
      el("div", { class: "split-grid" }, [input, output]),
      el("div", { class: "controls-row" }, [
        el("button", { class: "btn btn-primary", onclick: () => { output.value = encodeURIComponent(input.value); status.className = "status-bar status-ok"; status.textContent = "URL encoded."; } }, "Encode"),
        el("button", { class: "btn", onclick: () => { try { output.value = decodeURIComponent(input.value); status.className = "status-bar status-ok"; status.textContent = "URL decoded."; } catch (e) { status.className = "status-bar status-err"; status.textContent = "Malformed percent-encoding."; } } }, "Decode"),
        el("button", { class: "btn", onclick: () => copyText(output.value, status) }, "Copy Result"),
      ]),
      status
    );
  }

  // 7. Unix Timestamp
  function mountTimestamp(root) {
    const live = el("div", { class: "status-bar status-ok" }, "");
    setInterval(() => { live.textContent = "Current Unix Epoch: " + Math.floor(Date.now() / 1000) + " s  |  " + new Date().toISOString(); }, 1000);
    const tsIn = el("input", { class: "field", value: String(Math.floor(Date.now() / 1000)), placeholder: "Epoch seconds or milliseconds" });
    const resBox = el("textarea", { class: "code-box", style: "min-height:110px", readonly: "true" });
    function convert() {
      const raw = tsIn.value.trim();
      const num = Number(raw);
      if (!raw || Number.isNaN(num)) { resBox.value = "Invalid number"; return; }
      const ms = Math.abs(num) < 1e11 ? num * 1000 : num;
      const d = new Date(ms);
      resBox.value = `UTC ISO:   ${d.toISOString()}\nLocal:     ${d.toLocaleString()}\nSeconds:   ${Math.floor(ms / 1000)}\nMillisec:  ${ms}`;
    }
    convert();
    root.append(
      live,
      el("div", { class: "controls-row" }, [tsIn, el("button", { class: "btn btn-primary", onclick: convert }, "Convert")]),
      resBox
    );
  }

  // 8. UUID Generator
  function mountUuid(root) {
    const countIn = el("input", { class: "field field-inline", type: "number", min: "1", max: "100", value: "10" });
    const upperChk = el("input", { type: "checkbox" });
    const noDashChk = el("input", { type: "checkbox" });
    const out = el("textarea", { class: "code-box", readonly: "true" });
    const status = el("div", { class: "status-bar" }, "");
    function gen() {
      const n = Math.min(100, Math.max(1, parseInt(countIn.value, 10) || 10));
      const list = [];
      for (let i = 0; i < n; i++) {
        let id = crypto.randomUUID();
        if (noDashChk.checked) id = id.replace(/-/g, "");
        if (upperChk.checked) id = id.toUpperCase();
        list.push(id);
      }
      out.value = list.join("\n");
      status.className = "status-bar status-ok";
      status.textContent = `Generated ${n} UUID v4 values.`;
    }
    gen();
    root.append(
      el("div", { class: "controls-row" }, [
        el("label", {}, ["Count: ", countIn]),
        el("label", {}, [upperChk, " Uppercase"]),
        el("label", {}, [noDashChk, " Remove hyphens"]),
        el("button", { class: "btn btn-primary", onclick: gen }, "Generate"),
        el("button", { class: "btn", onclick: () => copyText(out.value, status) }, "Copy All"),
      ]),
      out,
      status
    );
  }

  // 9. Password Generator
  function mountPassword(root) {
    const lenIn = el("input", { class: "field field-inline", type: "number", min: "8", max: "128", value: "20" });
    const symChk = el("input", { type: "checkbox", checked: "true" });
    const out = el("input", { class: "field", readonly: "true", style: "font-size:1.1rem;font-weight:700" });
    const status = el("div", { class: "status-bar" }, "");
    function gen() {
      const len = Math.min(128, Math.max(8, parseInt(lenIn.value, 10) || 20));
      const charset = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789" + (symChk.checked ? "!@#$%^&*()-_=+[]{}?" : "");
      const arr = new Uint32Array(len);
      crypto.getRandomValues(arr);
      let pwd = "";
      for (let i = 0; i < len; i++) pwd += charset[arr[i] % charset.length];
      out.value = pwd;
      status.className = "status-bar status-ok";
      status.textContent = `Generated ${len}-character CSPRNG password locally.`;
    }
    gen();
    root.append(
      el("div", { class: "controls-row" }, [
        el("label", {}, ["Length: ", lenIn]),
        el("label", {}, [symChk, " Include symbols"]),
        el("button", { class: "btn btn-primary", onclick: gen }, "Regenerate"),
        el("button", { class: "btn", onclick: () => copyText(out.value, status) }, "Copy Password"),
      ]),
      out,
      status
    );
  }

  // 10. Word Counter
  function mountWordCounter(root) {
    const ta = el("textarea", { class: "code-box", placeholder: "Paste or type text here..." });
    const grid = el("div", { class: "stat-grid" });
    const metrics = ["Words", "Characters", "No Spaces", "Sentences", "Paragraphs", "Read Time"];
    const valNodes = {};
    metrics.forEach((m) => {
      const v = el("div", { class: "stat-val" }, "0");
      valNodes[m] = v;
      grid.appendChild(el("div", { class: "stat-box" }, [v, el("div", { class: "stat-lbl" }, m)]));
    });
    function update() {
      const t = ta.value;
      const cjk = (t.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g) || []).length;
      const latinWords = (t.replace(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g, " ").trim().match(/\S+/g) || []).length;
      const words = cjk + latinWords;
      valNodes["Words"].textContent = String(words);
      valNodes["Characters"].textContent = String(t.length);
      valNodes["No Spaces"].textContent = String(t.replace(/\s/g, "").length);
      valNodes["Sentences"].textContent = String((t.match(/[.!?。！？]+/g) || []).length || (t.trim() ? 1 : 0));
      valNodes["Paragraphs"].textContent = String(t.trim() ? t.trim().split(/\n\s*\n/).length : 0);
      valNodes["Read Time"].textContent = words === 0 ? "0 min" : Math.max(1, Math.ceil(words / 220)) + " min";
    }
    ta.addEventListener("input", update);
    root.append(ta, grid);
  }

  // 11. Case Converter
  function mountCaseConverter(root) {
    const ta = el("textarea", { class: "code-box", placeholder: "Type or paste text to transform..." });
    const status = el("div", { class: "status-bar" }, "Choose a transformation below.");
    const wordsOf = (s) => s.trim().replace(/([a-z])([A-Z])/g, "$1 $2").split(/[\s_-]+/).filter(Boolean);
    const actions = [
      ["UPPERCASE", (s) => s.toUpperCase()],
      ["lowercase", (s) => s.toLowerCase()],
      ["Title Case", (s) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())],
      ["camelCase", (s) => wordsOf(s).map((w, i) => i === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()).join("")],
      ["snake_case", (s) => wordsOf(s).map((w) => w.toLowerCase()).join("_")],
      ["kebab-case", (s) => wordsOf(s).map((w) => w.toLowerCase()).join("-")],
    ];
    const bar = el("div", { class: "controls-row" }, actions.map(([lbl, fn]) =>
      el("button", { class: "btn", onclick: () => { ta.value = fn(ta.value); status.className = "status-bar status-ok"; status.textContent = "Converted to " + lbl; } }, lbl)
    ).concat([el("button", { class: "btn btn-primary", onclick: () => copyText(ta.value, status) }, "Copy")]));
    root.append(ta, bar, status);
  }

  // 12. Text Diff
  function mountTextDiff(root) {
    const left = el("textarea", { class: "code-box", placeholder: "Original text..." });
    const right = el("textarea", { class: "code-box", placeholder: "Modified text..." });
    const out = el("div", { class: "diff-output" });
    function compare() {
      const a = left.value.split("\n"), b = right.value.split("\n");
      const m = a.length, n = b.length;
      const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
      for (let i = m - 1; i >= 0; i--)
        for (let j = n - 1; j >= 0; j--)
          dp[i][j] = a[i] === b[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
      out.innerHTML = "";
      let i = 0, j = 0;
      while (i < m && j < n) {
        if (a[i] === b[j]) { out.appendChild(el("div", { class: "diff-line diff-same" }, "  " + a[i])); i++; j++; }
        else if (dp[i + 1][j] >= dp[i][j + 1]) { out.appendChild(el("div", { class: "diff-line diff-del" }, "- " + a[i])); i++; }
        else { out.appendChild(el("div", { class: "diff-line diff-add" }, "+ " + b[j])); j++; }
      }
      while (i < m) out.appendChild(el("div", { class: "diff-line diff-del" }, "- " + a[i++]));
      while (j < n) out.appendChild(el("div", { class: "diff-line diff-add" }, "+ " + b[j++]));
    }
    root.append(
      el("div", { class: "split-grid" }, [left, right]),
      el("div", { class: "controls-row" }, [el("button", { class: "btn btn-primary", onclick: compare }, "Compare Texts")]),
      out
    );
  }

  // 13. Color Converter
  function mountColor(root) {
    const picker = el("input", { type: "color", value: "#2563eb", style: "width:54px;height:40px;border:none;cursor:pointer" });
    const hexIn = el("input", { class: "field field-inline", value: "#2563eb" });
    const swatch = el("div", { style: "height:64px;border-radius:10px;border:1px solid #e2e8f0;margin:12px 0;background:#2563eb" });
    const out = el("textarea", { class: "code-box", style: "min-height:110px", readonly: "true" });
    const status = el("div", { class: "status-bar" }, "");
    function parseHex(h) {
      let s = h.trim().replace(/^#/, "");
      if (s.length === 3) s = s.split("").map((c) => c + c).join("");
      if (!/^[0-9a-fA-F]{6}$/.test(s)) return null;
      return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16), "#" + s.toLowerCase()];
    }
    function update(val) {
      const rgb = parseHex(val);
      if (!rgb) { status.className = "status-bar status-err"; status.textContent = "Invalid HEX color."; return; }
      const [r, g, b, norm] = rgb;
      const rn = r / 255, gn = g / 255, bn = b / 255;
      const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn), d = max - min;
      let h = 0, s = 0, l = (max + min) / 2;
      if (d !== 0) {
        s = d / (1 - Math.abs(2 * l - 1));
        if (max === rn) h = ((gn - bn) / d) % 6;
        else if (max === gn) h = (bn - rn) / d + 2;
        else h = (rn - gn) / d + 4;
        h = Math.round(h * 60); if (h < 0) h += 360;
      }
      picker.value = norm;
      hexIn.value = norm;
      swatch.style.background = norm;
      out.value = `HEX:  ${norm}\nRGB:  rgb(${r}, ${g}, ${b})\nHSL:  hsl(${h}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
      status.className = "status-bar status-ok";
      status.textContent = "Converted.";
    }
    picker.addEventListener("input", () => update(picker.value));
    hexIn.addEventListener("input", () => update(hexIn.value));
    update("#2563eb");
    root.append(
      el("div", { class: "controls-row" }, [picker, hexIn, el("button", { class: "btn btn-primary", onclick: () => copyText(out.value, status) }, "Copy CSS")]),
      swatch, out, status
    );
  }

  // 14. JWT Decoder
  function mountJwtDecoder(root) {
    const input = el("textarea", { class: "code-box", placeholder: "Paste a JWT (eyJhbGciOi...) here..." });
    const output = el("textarea", { class: "code-box", readonly: "true", placeholder: "Decoded header and payload will appear here..." });
    const status = el("div", { class: "status-bar" }, "Note: this tool decodes only — it does NOT verify the token signature.");
    function b64UrlDecode(part) {
      let s = part.replace(/-/g, "+").replace(/_/g, "/");
      while (s.length % 4) s += "=";
      const bin = atob(s);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      return new TextDecoder().decode(bytes);
    }
    function timeLine(label, secs) {
      if (typeof secs !== "number") return null;
      const d = new Date(secs * 1000);
      return label + ": " + d.toLocaleString() + " (" + d.toISOString() + ")";
    }
    function decode() {
      const token = input.value.trim();
      if (!token) { status.className = "status-bar status-err"; status.textContent = "Paste a JWT first."; return; }
      const parts = token.split(".");
      if (parts.length !== 3) {
        status.className = "status-bar status-err";
        status.textContent = "Invalid JWT: expected 3 parts separated by dots, got " + parts.length + ".";
        return;
      }
      try {
        const header = JSON.parse(b64UrlDecode(parts[0]));
        const payload = JSON.parse(b64UrlDecode(parts[1]));
        const lines = [
          "HEADER",
          JSON.stringify(header, null, 2),
          "",
          "PAYLOAD",
          JSON.stringify(payload, null, 2),
        ];
        const times = [timeLine("Issued at (iat)", payload.iat), timeLine("Expires (exp)", payload.exp), timeLine("Not before (nbf)", payload.nbf)].filter(Boolean);
        if (times.length) lines.push("", "TIMES", ...times);
        output.value = lines.join("\n");
        if (typeof payload.exp === "number" && payload.exp * 1000 < Date.now()) {
          status.className = "status-bar status-err";
          status.textContent = "Decoded locally. This token is EXPIRED. Signature was not verified.";
        } else {
          status.className = "status-bar status-ok";
          status.textContent = "Decoded locally. Signature was not verified — do not trust these claims blindly.";
        }
      } catch (e) {
        status.className = "status-bar status-err";
        status.textContent = "Could not decode this token: " + e.message;
      }
    }
    root.append(
      el("div", { class: "split-grid" }, [input, output]),
      el("div", { class: "controls-row" }, [
        el("button", { class: "btn btn-primary", onclick: decode }, "Decode JWT"),
        el("button", { class: "btn", onclick: () => copyText(output.value, status) }, "Copy Result"),
      ]),
      status
    );
  }

  // 15. Remove Duplicate Lines
  function mountRemoveDupLines(root) {
    const input = el("textarea", { class: "code-box", placeholder: "Paste lines here, one per line..." });
    const output = el("textarea", { class: "code-box", readonly: "true", placeholder: "Unique lines will appear here..." });
    const ignoreCaseChk = el("input", { type: "checkbox" });
    const dropBlankChk = el("input", { type: "checkbox", checked: "true" });
    const status = el("div", { class: "status-bar" }, "Paste text and click Remove Duplicates.");
    function run() {
      const raw = input.value;
      const lines = raw === "" ? [] : raw.split(/\r\n|\r|\n/);
      const seen = new Set();
      const kept = [];
      lines.forEach((line) => {
        if (dropBlankChk.checked && line.trim() === "") return;
        const key = ignoreCaseChk.checked ? line.toLowerCase() : line;
        if (seen.has(key)) return;
        seen.add(key);
        kept.push(line);
      });
      output.value = kept.join("\n");
      status.className = "status-bar status-ok";
      status.textContent = `Before: ${lines.length} lines → After: ${kept.length} lines (removed ${lines.length - kept.length}).`;
    }
    root.append(
      el("div", { class: "split-grid" }, [input, output]),
      el("div", { class: "controls-row" }, [
        el("label", {}, [ignoreCaseChk, " Ignore case"]),
        el("label", {}, [dropBlankChk, " Remove blank lines"]),
        el("button", { class: "btn btn-primary", onclick: run }, "Remove Duplicates"),
        el("button", { class: "btn", onclick: () => copyText(output.value, status) }, "Copy Result"),
      ]),
      status
    );
  }

  // 16. Lorem Ipsum Generator
  function mountLoremIpsum(root) {
    const WORDS = ("lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum perspiciatis unde omnis iste natus error voluptatem accusantium doloremque laudantium totam rem aperiam eaque ipsa quae ab illo inventore veritatis quasi architecto beatae vitae dicta explicabo nemo enim ipsam voluptatem quia voluptas aspernatur odit aut fugit consequuntur magni dolores eos ratione sequi nesciunt neque porro quisquam numquam eius modi tempora incidunt magnam quaerat").split(" ");
    const modeSel = el("select", { class: "field field-inline" }, [
      el("option", { value: "paragraphs" }, "Paragraphs"),
      el("option", { value: "sentences" }, "Sentences"),
      el("option", { value: "words" }, "Words"),
    ]);
    const countIn = el("input", { class: "field field-inline", type: "number", min: "1", max: "10000", value: "3" });
    const out = el("textarea", { class: "code-box", readonly: "true" });
    const status = el("div", { class: "status-bar" }, "");
    const pick = () => WORDS[Math.floor(Math.random() * WORDS.length)];
    function sentence() {
      const n = 6 + Math.floor(Math.random() * 10);
      const words = Array.from({ length: n }, pick);
      words[0] = words[0][0].toUpperCase() + words[0].slice(1);
      return words.join(" ") + ".";
    }
    function gen() {
      const mode = modeSel.value;
      const count = Math.min(10000, Math.max(1, parseInt(countIn.value, 10) || 1));
      if (mode === "words") {
        out.value = Array.from({ length: count }, pick).join(" ");
      } else if (mode === "sentences") {
        out.value = Array.from({ length: count }, sentence).join(" ");
      } else {
        const paras = [];
        for (let p = 0; p < count; p++) {
          const sCount = 3 + Math.floor(Math.random() * 4);
          let para = Array.from({ length: sCount }, sentence).join(" ");
          if (p === 0) para = "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. " + para;
          paras.push(para);
        }
        out.value = paras.join("\n\n");
      }
      const wc = out.value.trim() ? out.value.trim().split(/\s+/).length : 0;
      status.className = "status-bar status-ok";
      status.textContent = `Generated ${count} ${mode} (${wc} words) locally.`;
    }
    gen();
    root.append(
      el("div", { class: "controls-row" }, [
        el("label", {}, ["Mode: ", modeSel]),
        el("label", {}, ["Count: ", countIn]),
        el("button", { class: "btn btn-primary", onclick: gen }, "Generate"),
        el("button", { class: "btn", onclick: () => copyText(out.value, status) }, "Copy Text"),
      ]),
      out,
      status
    );
  }

  // 17. Favicon Generator
  function mountFaviconGen(root) {
    const SIZES = [16, 32, 48, 180];
    const fileInput = el("input", { type: "file", accept: "image/*", style: "display:none" });
    const dropzone = el("div", { class: "dropzone" }, [
      el("div", { style: "font-weight:700;font-size:1.05rem;margin-bottom:6px" }, "Drop a logo image here or click to choose"),
      el("div", { style: "color:#64748b;font-size:0.88rem" }, "Generates 16 / 32 / 48 / 180px PNG favicons locally — zero uploads"),
    ]);
    const status = el("div", { class: "status-bar" }, "Waiting for image...");
    const results = el("div", { style: "display:flex;flex-wrap:wrap;gap:18px;margin-top:14px" });
    dropzone.addEventListener("click", () => fileInput.click());
    dropzone.addEventListener("dragover", (e) => { e.preventDefault(); dropzone.classList.add("dragover"); });
    dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
    dropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      dropzone.classList.remove("dragover");
      if (e.dataTransfer.files && e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]);
    });
    fileInput.addEventListener("change", () => { if (fileInput.files[0]) loadFile(fileInput.files[0]); });
    function loadFile(file) {
      if (!file.type || !file.type.startsWith("image/")) {
        status.className = "status-bar status-err";
        status.textContent = "That file is not an image. Please choose a PNG, JPG, WebP, or similar image file.";
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => render(img, file);
        img.onerror = () => { status.className = "status-bar status-err"; status.textContent = "Could not decode this image file."; };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    }
    function render(img, file) {
      results.innerHTML = "";
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      const sx = (img.naturalWidth - side) / 2;
      const sy = (img.naturalHeight - side) / 2;
      SIZES.forEach((size) => {
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        const preview = el("img", {
          src: canvas.toDataURL("image/png"),
          alt: size + "x" + size + " favicon preview",
          style: "width:" + Math.max(size, 48) + "px;height:" + Math.max(size, 48) + "px;image-rendering:auto;border:1px solid #e2e8f0;border-radius:6px;background:#fff",
        });
        const btn = el("button", { class: "btn", onclick: () => {
          canvas.toBlob((blob) => { if (blob) downloadBlob(blob, "favicon-" + size + "x" + size + ".png"); }, "image/png");
        } }, "Download " + size + "px");
        results.appendChild(el("div", { style: "display:flex;flex-direction:column;align-items:center;gap:8px" }, [
          preview,
          el("div", { style: "font-size:0.85rem;color:#475569" }, size + "×" + size + (size === 180 ? " (Apple touch)" : "")),
          btn,
        ]));
      });
      status.className = "status-bar status-ok";
      status.textContent = "Generated 4 favicon sizes from " + file.name + " (" + img.naturalWidth + "×" + img.naturalHeight + "). Click a size to download its PNG.";
    }
    root.append(fileInput, dropzone, status, results);
  }

  // Home search filter
  const homeSearch = document.getElementById("home-search");
  if (homeSearch) {
    homeSearch.addEventListener("input", () => {
      const q = homeSearch.value.trim().toLowerCase();
      document.querySelectorAll(".tool-card").forEach((card) => {
        const text = card.textContent.toLowerCase();
        card.style.display = !q || text.includes(q) ? "" : "none";
      });
    });
  }

  // Mount tool engine if on a tool page
  const app = document.getElementById("tool-app");
  if (app) {
    const engine = app.dataset.engine;
    const cfg = JSON.parse(app.dataset.config || "{}");
    const map = {
      image_convert: mountImageEngine,
      json_formatter: mountJsonFormatter,
      json_to_csv: mountJsonToCsv,
      csv_to_json: mountCsvToJson,
      base64: mountBase64,
      url_codec: mountUrlCodec,
      timestamp: mountTimestamp,
      uuid_gen: mountUuid,
      password_gen: mountPassword,
      word_counter: mountWordCounter,
      case_converter: mountCaseConverter,
      text_diff: mountTextDiff,
      color_converter: mountColor,
      jwt_decoder: mountJwtDecoder,
      remove_dup_lines: mountRemoveDupLines,
      lorem_ipsum: mountLoremIpsum,
      favicon_gen: mountFaviconGen,
    };
    if (map[engine]) map[engine](app, cfg);
  }
})();
