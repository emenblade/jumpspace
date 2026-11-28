(() => {
  "use strict";

  const searchInput = document.getElementById("search");
  const searchStatus = document.getElementById("search-status");
  const noResults = document.getElementById("no-results");
  const clearSearch = document.getElementById("clear-search");
  const toTop = document.getElementById("to-top");

  const searchables = Array.from(document.querySelectorAll(".searchable"));
  const scopes = Array.from(document.querySelectorAll(".search-scope"));

  const normalize = (s) => s.toLowerCase().replace(/\s+/g, " ").trim();
  const tokensOf = (q) => normalize(q).split(" ").filter(Boolean);
  let lastQuery = "";

  function applySearch(raw) {
    const query = normalize(raw);
    const tokens = tokensOf(query);

    if (!tokens.length) {
      searchables.forEach((el) => { el.hidden = false; });
      scopes.forEach((el) => { el.hidden = false; });
      document.querySelectorAll(".table-wrap").forEach((el) => { el.hidden = false; });
      document.querySelectorAll(".subhead, .fine").forEach((el) => { el.hidden = false; });
      document.querySelectorAll("details").forEach((el) => { el.open = el.dataset.wasOpen === "1"; });
      searchStatus.textContent = "";
      noResults.hidden = true;
      lastQuery = "";
      return;
    }

    const textCache = new Map();
    let matches = 0;

    searchables.forEach((el) => {
      if (!textCache.has(el)) textCache.set(el, normalize(el.textContent));
      const haystack = textCache.get(el);
      const hit = tokens.every((t) => haystack.includes(t));
      el.hidden = !hit;
      if (hit) matches++;
    });

    scopes.forEach((scope) => {
      scope.hidden = !scope.querySelector(".searchable:not([hidden])");
    });

    document.querySelectorAll(".table-wrap").forEach((wrap) => {
      const rows = wrap.querySelectorAll("tbody tr.searchable");
      if (!rows.length) return;
      const visible = wrap.querySelectorAll("tbody tr.searchable:not([hidden])").length;
      wrap.hidden = visible === 0;
    });

    // Hide sub-headings whose following block has no visible matches.
    document.querySelectorAll(".subhead").forEach((head) => {
      let el = head.nextElementSibling;
      let hasVisible = false;
      while (el && !el.classList.contains("subhead")) {
        if (el.classList.contains("searchable") && !el.hidden) { hasVisible = true; break; }
        if (!el.hidden && el.querySelector && el.querySelector(".searchable:not([hidden])")) { hasVisible = true; break; }
        el = el.nextElementSibling;
      }
      head.hidden = !hasVisible;
    });

    // Hide table footnotes when their table is filtered out.
    document.querySelectorAll(".table-wrap").forEach((wrap) => {
      if (!wrap.hidden) return;
      let el = wrap.nextElementSibling;
      while (el && el.tagName === "P" && el.classList.contains("fine")) {
        el.hidden = true;
        el = el.nextElementSibling;
      }
    });

    document.querySelectorAll("details").forEach((details) => {
      if (!("wasOpen" in details.dataset)) details.dataset.wasOpen = details.open ? "1" : "0";
      const hasVisible = details.querySelector(".searchable:not([hidden])");
      const selfVisible = details.classList.contains("searchable") && !details.hidden;
      details.open = Boolean(hasVisible || selfVisible);
    });

    searchStatus.textContent = `Showing ${matches} match${matches === 1 ? "" : "es"} for “${raw.trim()}” · Esc to clear`;
    noResults.hidden = matches !== 0;

    if (!lastQuery && matches) {
      const firstVisible = scopes.find((scope) => !scope.hidden);
      if (firstVisible) {
        const y = firstVisible.getBoundingClientRect().top + window.scrollY - 88;
        window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
      }
    }
    lastQuery = query;
  }

  searchInput.addEventListener("input", (e) => applySearch(e.target.value));

  clearSearch.addEventListener("click", () => {
    searchInput.value = "";
    applySearch("");
    searchInput.focus();
  });

  document.addEventListener("keydown", (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if (e.key === "/" && !typing) {
      e.preventDefault();
      searchInput.focus();
      searchInput.select();
    }
    if (e.key === "Escape" && (typing || searchInput.value)) {
      searchInput.value = "";
      applySearch("");
      searchInput.blur();
    }
  });

  // Label table cells for the mobile card layout
  document.querySelectorAll("table.table").forEach((table) => {
    const headers = Array.from(table.querySelectorAll("thead th")).map((th) => th.textContent.trim());
    table.querySelectorAll("tbody tr").forEach((row) => {
      Array.from(row.children).forEach((cell, index) => {
        if (!cell.dataset.label) cell.dataset.label = headers[index] || "";
      });
    });
  });

  // Sortable tables
  document.querySelectorAll("table.sortable").forEach((table) => {
    const headers = Array.from(table.querySelectorAll("thead th"));
    headers.forEach((th, index) => {
      if (!th.classList.contains("sort")) return;
      th.tabIndex = 0;
      th.setAttribute("role", "button");
      const run = () => sortTable(table, th, index);
      th.addEventListener("click", run);
      th.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); run(); }
      });
    });
  });

  function cellValue(row, index) {
    const cell = row.children[index];
    if (!cell) return "";
    const text = cell.textContent.trim();
    const num = parseFloat(text.replace(/[^0-9.\-]/g, ""));
    return { text, num: Number.isFinite(num) ? num : null };
  }

  function sortTable(table, th, index) {
    const tbody = table.querySelector("tbody");
    if (!tbody) return;
    const rows = Array.from(tbody.querySelectorAll("tr"));
    if (rows.length < 2) return;

    const dir = th.dataset.dir === "asc" ? "desc" : "asc";
    table.querySelectorAll("thead th").forEach((h) => { delete h.dataset.dir; });
    th.dataset.dir = dir;

    const allNumeric = rows.every((row) => {
      const v = cellValue(row, index);
      return v.num !== null || v.text === "—" || v.text === "";
    });

    rows.sort((a, b) => {
      const av = cellValue(a, index);
      const bv = cellValue(b, index);
      let cmp;
      if (allNumeric) {
        cmp = (av.num ?? -Infinity) - (bv.num ?? -Infinity);
      } else {
        cmp = av.text.localeCompare(bv.text, undefined, { numeric: true, sensitivity: "base" });
      }
      return dir === "asc" ? cmp : -cmp;
    });

    const frag = document.createDocumentFragment();
    rows.forEach((row) => frag.appendChild(row));
    tbody.appendChild(frag);
  }

  // Active TOC / top nav
  const sections = Array.from(document.querySelectorAll("main section[id]"));
  const tocLinks = new Map();
  document.querySelectorAll("[data-toc], .topnav a").forEach((a) => {
    const id = a.getAttribute("href")?.slice(1);
    if (!id) return;
    if (!tocLinks.has(id)) tocLinks.set(id, []);
    tocLinks.get(id).push(a);
  });

  const setActive = (id) => {
    document.querySelectorAll("[data-toc], .topnav a").forEach((a) => a.classList.remove("active"));
    (tocLinks.get(id) || []).forEach((a) => a.classList.add("active"));
  };

  if ("IntersectionObserver" in window && sections.length) {
    const visible = new Map();
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        visible.set(entry.target.id, entry.isIntersecting ? entry.intersectionRatio : 0);
      });
      let best = null;
      let ratio = 0;
      visible.forEach((value, id) => {
        if (value > ratio) { ratio = value; best = id; }
      });
      if (best) setActive(best);
    }, { rootMargin: "-18% 0px -68% 0px", threshold: [0, 0.05, 0.2, 0.5, 1] });

    sections.forEach((section) => observer.observe(section));
  }

  // Back to top
  const onScroll = () => {
    toTop.classList.toggle("visible", window.scrollY > 700);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  toTop.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    document.getElementById("search").blur();
  });
})();
