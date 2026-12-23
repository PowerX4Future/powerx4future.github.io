/* Publication browser. Load papers.js first. No network connection is needed. */
(() => {
  "use strict";

  const categories = new Map([
    ["", "All"], ["Journal", "Journals"], ["Conference", "Conferences"],
    ["Book", "Book"], ["Patent", "Patents"], ["Thesis", "Theses"]
  ]);
  const pageSize = 10;
  const normalize = text => text.toLowerCase().normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const plainAuthors = paper => paper.authors.replace(/[†*]/g, "");
  const records = [...window.PAPERS].sort((a, b) => b.year - a.year);
  const index = new Map(records.map(p => [p.id, normalize([
    p.id, p.type, p.year, p.title, p.authors, p.venue, p.detail, p.doi, p.status
  ].join(" "))]));

  function element(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }

  function button(label, action, className = "") {
    const el = element("button", className, label);
    el.type = "button";
    el.addEventListener("click", action);
    return el;
  }

  function citation(p) {
    const source = [p.venue, p.detail.replace(/ · /g, ", "), String(p.year)]
      .filter(Boolean).join(", ");
    const status = p.status ? " (" + p.status.toLowerCase() + ")" : "";
    return plainAuthors(p) + ', “' + p.title + ',” ' + source + status + "." +
      (p.doi ? " https://doi.org/" + p.doi : "");
  }

  async function copyCitation(p, btn) {
    const text = citation(p);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard access can be unavailable on local files or in private windows.
      const field = element("textarea");
      field.value = text;
      field.readOnly = true;
      field.style.cssText = "position:fixed;left:-10000px;top:0";
      document.body.append(field);
      field.select();
      let copied = false;
      try { copied = document.execCommand("copy"); } catch { /* Manual copy below. */ }
      field.remove();
      btn.focus({ preventScroll: true });
      if (!copied) {
        window.prompt("Copy this citation", text);
        return;
      }
    }
    btn.textContent = "Copied";
    setTimeout(() => { btn.textContent = "Copy citation"; }, 1800);
  }

  function bibtex(p) {
    const type = { Journal: "article", Conference: "inproceedings", Book: "book",
      Thesis: p.detail.startsWith("Ph.D.") ? "phdthesis" : "mastersthesis",
      Patent: "misc" }[p.type];
    const author = plainAuthors(p).replace(/ et al\.$/, " and others")
      .replace(/,? and |, /g, " and ");
    const fields = { author, title: "{" + p.title + "}", year: p.year };
    if (p.type === "Journal") {
      fields.journal = p.venue;
      fields.volume = p.detail.match(/Vol\. (\d+)/)?.[1];
      fields.number = p.detail.match(/no\. (\d+)/)?.[1];
    } else if (p.type === "Conference") {
      fields.booktitle = p.venue;
      if (p.status === "Accepted") fields.note = "Accepted";
    } else if (p.type === "Book") {
      fields.publisher = p.venue;
    } else if (p.type === "Thesis") {
      fields.school = p.venue;
    } else {
      fields.howpublished = p.venue;
      fields.note = p.status === "Grant" ? "Patent" : "Patent application publication";
    }
    fields.pages = p.detail.match(/(?:pp\. |article )([0-9–]+)/)?.[1].replace(/–/g, "--");
    fields.doi = p.doi;
    fields.url = p.url;
    const entries = Object.entries(fields).filter(([, value]) => value)
      .map(([key, value]) => "  " + key + " = {" + String(value).replace(/[&%#_]/g, "\\$&") + "}");
    return "@" + type + "{PowerX4Future" + p.year + p.id + ",\n" + entries.join(",\n") + "\n}\n";
  }

  function renderPaper(p) {
    const article = element("article", "paper");
    article.id = p.id;
    const meta = element("div", "pmeta");
    meta.append(element("span", "pyear", String(p.year)), " ", element("span", "ptype", p.type));
    if (p.status) meta.append(" ", element("span", "status", p.status));
    const info = element("div", "pinfo");
    info.append(element("h3", "", p.title), element("p", "", p.authors),
      element("p", "", [p.venue, p.detail].filter(Boolean).join(" · ")));

    const actions = element("div", "pactions");
    if (p.url) {
      const label = p.doi ? "DOI" : p.type === "Patent" ? "Patent record" :
        p.type === "Conference" ? "Program" : "University record";
      const link = element("a", "", label + " ↗");
      link.href = p.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.title = p.doi || p.venue;
      actions.append(link);
    }
    const copy = button("Copy citation", () => copyCitation(p, copy));
    copy.setAttribute("aria-live", "polite");
    const download = element("a", "", "BibTeX");
    download.href = "data:text/plain;charset=utf-8," + encodeURIComponent(bibtex(p));
    download.download = "PowerX4Future-" + p.id + ".bib";
    download.title = "Download BibTeX citation";
    actions.append(copy, download);
    info.append(actions);
    article.append(meta, info);
    return article;
  }

  function start() {
    const get = id => document.getElementById(id);
    const form = get("pubFilters");
    if (!form) return;
    const search = get("search"), year = get("year"), kinds = get("kinds");
    const count = get("count"), papers = get("papers"), next = get("next");
    const controls = new Map();
    let type = "", matches = [], shown = 0;
    const reset = button("Clear filters", () => {
      type = search.value = year.value = "";
      update();
      search.focus();
    }, "reset");
    const more = button("Show more", () => {
      const firstNew = matches[shown];
      appendPage(pageSize);
      if (firstNew) {
        const el = get(firstNew.id);
        el.tabIndex = -1;
        el.focus({ preventScroll: true });
      }
    }, "btn");
    for (const [key, label] of categories) {
      const choice = button(label, () => { type = key; update(); });
      controls.set(key, choice);
      kinds.append(choice);
    }
    for (const y of new Set(records.map(p => p.year))) {
      year.add(new Option(String(y), String(y)));
    }

    function appendPage(size) {
      const chunk = matches.slice(shown, shown + size);
      papers.append(...chunk.map(renderPaper));
      shown += chunk.length;
      const total = matches.length;
      const label = total === 0 ? "No matching records" :
        "Showing " + shown + " of " + total + (total === 1 ? " record" : " records");
      count.replaceChildren(element("span", "", label));
      if (type || year.value || search.value) count.append(reset);
      if (shown < total) next.replaceChildren(more);
      else next.replaceChildren();
    }

    function render(targetId = "") {
      for (const [key, btn] of controls) btn.setAttribute("aria-pressed", String(type === key));
      const words = normalize(search.value).split(" ").filter(Boolean);
      matches = records.filter(p =>
        (!type || p.type === type) && (!year.value || p.year === Number(year.value)) &&
        words.every(word => index.get(p.id).includes(word))
      );
      const position = matches.findIndex(p => p.id === targetId);
      shown = 0;
      papers.replaceChildren();
      appendPage(pageSize * Math.max(1, Math.ceil((position + 1) / pageSize)));
      if (!matches.length) {
        papers.append(element("p", "empty", "Try a different keyword, year or publication type."));
      }
      if (position >= 0) {
        requestAnimationFrame(() => get(targetId)?.scrollIntoView({ block: "start" }));
      }
    }

    function update() {
      const url = new URL(location.href);
      for (const [key, value] of Object.entries({ type, year: year.value, q: search.value.trim() })) {
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      }
      url.hash = "";
      // Some browsers restrict local file URL changes. Filtering still works there.
      try { history.replaceState(null, "", url); } catch { /* file:// */ }
      render();
    }

    function readUrl() {
      const params = new URLSearchParams(location.search);
      type = params.get("type") || "";
      if (!categories.has(type)) type = "";
      year.value = params.get("year") || "";
      if (year.selectedIndex === -1) year.value = "";
      search.value = params.get("q") || "";
      render(location.hash.slice(1));
    }

    search.addEventListener("input", update);
    year.addEventListener("change", update);
    form.addEventListener("submit", event => { event.preventDefault(); update(); });
    window.addEventListener("popstate", readUrl);
    window.addEventListener("hashchange", readUrl);
    readUrl();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
