/* "Costs and help" page: your numbers (saved on this device only), a sample estimate, loans,
   down payment programs, homestead, free counseling and the words in plain English.
   window.Help. Needs window.Costs. */
(function () {
  "use strict";

  const KEY = "house-search-settings";

  function el(tag, attrs, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") node.className = v;
      else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) node.append(kid);
    return node;
  }
  const money = (n) => window.Costs.money(n);
  const out = (url, text) => el("a", { href: url, target: "_blank", rel: "noopener noreferrer" }, text);
  const prettyDate = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

  /* Settings live in this browser only. Only what you changed is saved, so the interest rate
     keeps following Freddie Mac's weekly number until you type your own. */
  function loadSettings(data) {
    const d = window.Costs.defaults(data);
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) {}
    const s = { ...d };
    for (const k of Object.keys(d)) if (k in saved) s[k] = saved[k];
    return s;
  }
  function saveSettings(s, data) {
    const d = window.Costs.defaults(data);
    const changed = {};
    for (const k of Object.keys(d)) if (s[k] !== d[k]) changed[k] = s[k];
    localStorage.setItem(KEY, JSON.stringify(changed));
  }

  /* ---------- your numbers ---------- */
  function field(label, input, hint) {
    return el("label", { class: "hf" }, el("span", { class: "hf-label" }, label), input, hint && el("span", { class: "hf-hint" }, hint));
  }
  function numberInput(id, value, attrs) {
    return el("input", { class: "input", id, type: "number", inputmode: "decimal", value: value == null ? "" : String(value), ...attrs });
  }
  function textInput(id, value, attrs) {
    return el("input", { class: "input", id, type: "text", value: value || "", autocomplete: "off", ...attrs });
  }

  function settingsForm(ctx) {
    const { data } = ctx;
    const d = window.Costs.defaults(data);
    const s = ctx.settings;
    const rate = data.rate || data.rate_fallback;
    const loan = el("select", { class: "input", id: "h-loan" },
      el("option", { value: "fha" }, "FHA"),
      el("option", { value: "conventional" }, "Conventional, 3% down programs"),
      el("option", { value: "other" }, "Other, no mortgage insurance"));
    loan.value = s.loanType;
    const inputs = {
      loanType: loan,
      downPct: numberInput("h-down", s.downPct, { min: "0", max: "100", step: "0.5" }),
      ratePct: numberInput("h-rate", s.ratePct, { min: "0", max: "20", step: "0.01", placeholder: String(rate.rate) }),
      convMiMonthly: numberInput("h-pmi", s.convMiMonthly || "", { min: "0", step: "1", placeholder: "0" }),
      insuranceYear: numberInput("h-ins", s.insuranceYear, { min: "0", step: "1", placeholder: String(data.insurance["Miami-Dade"]) }),
      floodYear: numberInput("h-flood", s.floodYear || "", { min: "0", step: "1", placeholder: "0" }),
      otherClosing: numberInput("h-other", s.otherClosing || "", { min: "0", step: "100", placeholder: "0" }),
      browardMills: numberInput("h-broward", s.browardMills, { min: "0", max: "40", step: "0.0001", placeholder: "e.g. 20.5" }),
      yourName: textInput("h-name", s.yourName, { maxlength: "60", autocapitalize: "words" }),
      myAgentName: textInput("h-aname", s.myAgentName, { maxlength: "60", autocapitalize: "words" }),
      myAgentEmail: el("input", { class: "input", id: "h-aemail", type: "email", value: s.myAgentEmail || "", autocomplete: "off", maxlength: "120", inputmode: "email", autocapitalize: "none" }),
    };
    const pmiRow = field("Conventional mortgage insurance, $ a month", inputs.convMiMonthly, "From your lender's quote. Left blank, it isn't counted.");

    function read() {
      const n = (k, fallback) => {
        const v = inputs[k].value.trim();
        if (v === "") return fallback;
        const x = Number(v);
        return isFinite(x) && x >= 0 ? x : fallback;
      };
      return {
        loanType: inputs.loanType.value,
        downPct: n("downPct", d.downPct),
        ratePct: n("ratePct", d.ratePct),
        convMiMonthly: n("convMiMonthly", 0),
        insuranceYear: n("insuranceYear", null),
        floodYear: n("floodYear", 0),
        otherClosing: n("otherClosing", 0),
        browardMills: n("browardMills", null),
        yourName: inputs.yourName.value.trim(),
        myAgentName: inputs.myAgentName.value.trim(),
        myAgentEmail: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inputs.myAgentEmail.value.trim()) ? inputs.myAgentEmail.value.trim() : "",
      };
    }
    function changed() {
      pmiRow.hidden = inputs.loanType.value !== "conventional";
      ctx.onChange(read());
    }
    for (const input of Object.values(inputs)) input.addEventListener(input.tagName === "SELECT" ? "change" : "input", changed);
    pmiRow.hidden = s.loanType !== "conventional";

    const useRate = el("button", { type: "button", class: "linkbtn", onclick: () => { inputs.ratePct.value = String(rate.rate); changed(); } }, "Use this week's");
    const reset = el("button", { type: "button", class: "linkbtn", onclick: () => {
      localStorage.removeItem(KEY);
      ctx.onChange(window.Costs.defaults(data), true);
    } }, "Reset to the starting numbers");

    return el("section", { class: "hp-sec", id: "numbers" },
      el("h2", {}, "Your numbers"),
      el("p", { class: "lp-muted" }, "Saved on this device only. They never leave it."),
      el("div", { class: "hf-grid" },
        field("Loan type", inputs.loanType),
        field("Down payment, %", inputs.downPct, `FHA's minimum is ${data.fha.min_down_pct}% with a ${data.fha.min_score}+ credit score.`),
        field("Interest rate, %", inputs.ratePct,
          [`Freddie Mac's average for the week of ${prettyDate(rate.week)}: ${rate.rate}%. `, useRate]),
        pmiRow,
        field("Homeowners insurance, $ a year", inputs.insuranceYear,
          `Blank uses the state's average with wind: Miami-Dade ${money(data.insurance["Miami-Dade"])}, Broward ${money(data.insurance.Broward)}.`),
        field("Flood insurance, $ a year", inputs.floodYear, ["Add a quote if the house is in a flood zone. ", out(data.links.fema, "FEMA flood maps")]),
        field("Other closing costs, $", inputs.otherClosing, "From your lender's Loan Estimate: lender fees, title, inspection and the rest."),
        field("Broward tax rate, mills", inputs.browardMills, "Only needed for Broward houses. The Broward Property Appraiser shows it per address."),
        field("Your name", inputs.yourName, "Signs the messages to agents."),
        field("Your agent's name", inputs.myAgentName),
        field("Your agent's email", inputs.myAgentEmail, "Turns on Send to my agent on each house.")),
      el("p", {}, reset),
      el("p", { class: "lp-note" }, data.rate_source.note, " ", out(data.rate_source.about_url, "About the survey")));
  }

  function sample(ctx) {
    const C = window.Costs, { data, settings } = ctx;
    const prices = ctx.houses.map(C.realPrice).filter(Boolean);
    const mid = C.median(prices);
    if (!mid) return el("section", { class: "hp-sec", id: "sample" });
    const price = Math.round(mid / 1000) * 1000;
    const h = { price, county: "Miami-Dade", city: "North Miami" };
    const m = C.monthly(h, settings, data);
    const cash = C.cashToClose(price, settings, data);
    return el("section", { class: "hp-sec lp-box", id: "sample" },
      el("h2", {}, `Example: a ${money(price)} house in North Miami`),
      el("p", { class: "lp-muted" }, `${money(price)} is the middle price of the ${prices.length} houses your filters show.`),
      el("p", { class: "lp-total" }, "About ", el("b", {}, money(m.total)), " a month"),
      m.warnings.map((w) => el("p", { class: "lp-warn" }, w)),
      el("p", {}, `Loan payment ${money(m.parts.loan)} · mortgage insurance ${money(m.parts.mi)} · tax ${money(m.parts.tax)} · insurance ${money(m.parts.insurance)}` + (m.parts.flood ? ` · flood ${money(m.parts.flood)}` : "")),
      el("p", {}, `First year, before homestead, about ${money(m.total - m.parts.tax + m.firstYearTax)} a month.`),
      el("p", {}, `Cash to close, about ${money(cash.total)}: ${money(cash.down)} down plus ${money(cash.taxes)} in Florida mortgage taxes` + (cash.other ? ` plus ${money(cash.other)} other costs.` : ", before your lender's other closing costs.")));
  }

  /* ---------- facts ---------- */
  function sources(list) {
    return el("p", { class: "lp-note" }, "Sources: ", list.map((s, i) => [i ? " · " : "", out(s.url, s.name)]));
  }

  function loans(data) {
    const L = data.loan_limits;
    return el("section", { class: "hp-sec" },
      el("h2", {}, "Loans for first-time buyers"),
      el("div", { class: "hp-cards" },
        el("div", { class: "hp-card" }, el("h3", {}, "FHA"),
          el("p", {}, `${data.fha.min_down_pct}% down with a credit score of ${data.fha.min_score} or higher; ${data.fha.low_score_down_pct}% down from 500 to 579. `
            + `Mortgage insurance: ${data.fha.upfront_pct}% of the loan added at the start, plus about ${data.fha.annual_pct_over_95}% a year (${data.fha.annual_pct_other}% with 5% or more down). `
            + `${L.year} limit in Miami-Dade and Broward: ${money(L.fha["Miami-Dade"])}.`),
          sources(data.fha.sources)),
        el("div", { class: "hp-card" }, el("h3", {}, "HomeReady and Home Possible"),
          el("p", {}, `Conventional loans with ${data.conventional.min_down_pct}% down when your income is at or under 80% of the area median for the address. `
            + `Mortgage insurance is quoted by the lender. ${L.year} conventional limit: ${money(L.conforming)}.`),
          el("p", {}, "Look up the income limit for an address: ", out(data.links.fannie_ami, "Fannie Mae's tool"), " · ", out(data.links.freddie_map, "Freddie Mac's map")),
          sources(data.conventional.sources))),
      sources(L.sources));
  }

  function programCard(p, checkedDate) {
    const flags = [];
    if (p.checked === false) flags.push(el("span", { class: "tag warn" }, "Not checked yet"));
    else if (p.open === false) flags.push(el("span", { class: "tag bad" }, "Closed right now"));
    return el("div", { class: "hp-card" },
      el("h3", {}, p.name), el("p", { class: "lp-muted" }, p.by), flags.length && el("div", { class: "tags" }, flags),
      p.gives.length && el("ul", {}, p.gives.map((g) => el("li", {}, g))),
      p.needs && el("p", {}, el("b", {}, "Who qualifies: "), p.needs),
      p.limits && el("p", {}, el("b", {}, "Limits: "), p.limits),
      el("p", {}, el("b", {}, "Status: "), p.status, ` (checked ${checkedDate})`),
      (p.url || p.extra_url) && el("p", {}, p.url && out(p.url, "Official page"), p.url && p.extra_url && " · ", p.extra_url && out(p.extra_url, "More from the same office")));
  }

  function programs(data) {
    const checked = prettyDate(data.checked);
    const groups = [
      ["Florida", (p) => p.counties.length > 1 && !p.cities],
      ["Miami-Dade County", (p) => p.counties.length === 1 && p.counties[0] === "Miami-Dade" && !p.cities],
      ["Cities", (p) => p.cities && p.counties.includes("Miami-Dade")],
      ["Broward", (p) => p.counties.length === 1 && p.counties[0] === "Broward"],
    ];
    return el("section", { class: "hp-sec" },
      el("h2", {}, "Help with the down payment"),
      el("p", { class: "lp-muted" }, "Most of these need an approved homebuyer class and income under a limit. City programs only count when the address is inside that city's limits, which a mailing city name doesn't always tell you."),
      groups.map(([title, test]) => {
        const list = data.programs.filter(test);
        return list.length ? [el("h3", { class: "hp-group" }, title), el("div", { class: "hp-cards" }, list.map((p) => programCard(p, checked)))] : null;
      }));
  }

  function homestead(data) {
    const h = data.homestead;
    return el("section", { class: "hp-sec" },
      el("h2", {}, "Homestead exemption"),
      el("p", {}, "Florida lowers the taxable value of the home you live in. You have to own it and live in it on January 1, then file with the Property Appraiser by March 1. Buy in 2027 and your first homestead year is 2028."),
      el("p", {}, `Amendment 3 makes it much bigger: ${money(h.non_school["2028"])} of value is exempt from non-school taxes from 2028 (${money(h.non_school["2027"])} in 2027), and ${money(h.school)} from school taxes. `
        + "That's why each house shows two tax numbers: your first bill, before homestead, and the bills after."),
      el("p", {}, h.newcomer),
      el("p", {}, out(data.links.property_appraiser, "Miami-Dade Property Appraiser")),
      sources(h.sources));
  }

  function freeHelp(data) {
    return el("section", { class: "hp-sec" },
      el("h2", {}, "Free help"),
      el("p", {}, "A HUD-approved housing counselor can go over your income, credit and which programs you qualify for, and many offer the homebuyer class the programs ask for."),
      el("p", {}, out(data.links.hud_counselors, "Find a counselor (HUD)"), " · ", out(data.links.cfpb_counselors, "Find a counselor (CFPB)")));
  }

  function glossary(data) {
    return el("section", { class: "hp-sec" },
      el("h2", {}, "The words, in plain English"),
      el("dl", { class: "hp-dl" }, data.glossary.map((g) => [el("dt", {}, g.term), el("dd", {}, g.text)])));
  }

  function render(ctx) {
    const back = el("button", { type: "button", class: "btn back", onclick: ctx.back }, "Back to list");
    if (!ctx.data) {
      return el("article", { class: "wide hp" }, el("div", { class: "lp-bar" }, back),
        el("p", { class: "lp-muted" }, "Couldn't load the cost data. Try again after the next search."));
    }
    let sampleBox = sample(ctx);
    const page = el("article", { class: "wide hp" },
      el("div", { class: "lp-bar" }, back),
      el("h1", { class: "hp-title" }, "Costs and first-time buyer help"),
      el("p", { class: "lp-muted hp-lede" }, "Estimates and public program facts for Miami-Dade and Broward, checked " + prettyDate(ctx.data.checked) + "."),
      el("div", { class: "hp-top" }, settingsForm(ctx), sampleBox),
      loans(ctx.data), programs(ctx.data), homestead(ctx.data), freeHelp(ctx.data), glossary(ctx.data),
      el("p", { class: "hp-disclaimer" }, "These are estimates from public sources, not loan advice. A lender or a HUD-approved housing counselor confirms what you qualify for. FHA with 3.5% down is the starting setting, not a recommendation."));
    page.refreshSample = () => sampleBox.replaceWith(sampleBox = sample(ctx));
    return page;
  }

  window.Help = { render, loadSettings, saveSettings };
})();
