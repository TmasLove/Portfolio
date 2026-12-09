/* Money math and message drafts for the house search. No page code here, so it can be tested
   with Node (tests/js/costs.test.js). In the browser it is window.Costs.

   Every figure comes from house_search/data/costs.json, which names its sources. These are
   estimates; a lender or HUD-approved counselor confirms the real numbers. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Costs = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const YEARS = 30;
  const round = Math.round;
  const words = (s) => String(s || "").toLowerCase().replace(/-/g, " ").split(/\s+/).filter(Boolean).join(" ");

  function defaults(data) {
    const rate = data.rate || data.rate_fallback;
    return {
      loanType: "fha", downPct: data.fha.min_down_pct, ratePct: rate.rate,
      convMiMonthly: 0, insuranceYear: null, floodYear: 0, otherClosing: 0, browardMills: null,
      yourName: "", myAgentName: "", myAgentEmail: "",
    };
  }

  function payment(principal, ratePct, years) {
    const n = (years || YEARS) * 12;
    const r = ratePct / 100 / 12;
    if (!principal) return 0;
    if (!r) return principal / n;
    return (principal * r) / (1 - Math.pow(1 + r, -n));
  }

  function countyOf(house) {
    return house.county || "Miami-Dade"; // houses saved before counties were collected
  }

  /* The loan amount and monthly mortgage insurance for a price, by loan type. */
  function loanFor(price, s, data) {
    const downPct = Number(s.downPct) || 0;
    const down = round((price * downPct) / 100);
    const base = price - down;
    const out = { down, base, loan: base, mi: 0, warnings: [], notes: [] };
    if (s.loanType === "fha") {
      const f = data.fha;
      out.loan = round(base * (1 + f.upfront_pct / 100));
      const annual = base / price > 0.95 ? f.annual_pct_over_95 : f.annual_pct_other;
      out.mi = round((base * annual) / 100 / 12);
      if (downPct < f.min_down_pct)
        out.warnings.push(`FHA needs at least ${f.min_down_pct}% down (with a ${f.min_score}+ credit score).`);
    } else if (s.loanType === "conventional") {
      out.mi = round(Number(s.convMiMonthly) || 0);
      if (downPct < data.conventional.min_down_pct)
        out.warnings.push(`Low down payment conventional loans need at least ${data.conventional.min_down_pct}% down.`);
      if (!out.mi && downPct < 20) out.notes.push("Mortgage insurance not included; ask your lender for a quote.");
    }
    return out;
  }

  /* Total property tax rate (mills = dollars per $1,000 of value) for the house's city.
     Returns null when no rate is loaded, so the page asks instead of guessing. */
  function taxRate(house, s, data) {
    const county = countyOf(house);
    const t = data.tax;
    if (county === "Broward") {
      const mills = Number(s.browardMills);
      return mills > 0 ? { mills, label: "the Broward rate you entered", note: "" } : null;
    }
    const cities = t.cities[county];
    if (!cities) return null;
    const want = words(house.city);
    let name = Object.keys(cities).find((c) => words(c) === want);
    if (!name) {
      const alias = Object.keys(t.aliases || {}).find((a) => words(a) === want);
      if (alias) name = t.aliases[alias];
    }
    if (name) {
      return {
        mills: cities[name], label: `the City of ${name} rate`,
        note: `Uses the City of ${name} rate. Some ${name} mailing addresses are outside city limits; the Property Appraiser shows the exact rate.`,
      };
    }
    const mills = (t.unincorporated || {})[county];
    if (!mills) return null;
    const place = house.city ? `${house.city} isn't a city, so this` : "This";
    return { mills, label: "the unincorporated county rate", note: `${place} uses the unincorporated ${county} rate.` };
  }

  /* Some auction listings show an opening bid or the county's assessed value where the price goes.
     Neither is what the house will sell for, so no estimate is worked out from it. */
  const NOT_A_PRICE = ["opening_bid", "assessed"];
  const PRICE_LABEL = { list: "list price", estimate: "estimated value", opening_bid: "opening bid", assessed: "assessed value" };
  function priceLabel(house) { return (house && PRICE_LABEL[house.price_basis]) || ""; }
  function realPrice(house) {
    return house && house.price && !NOT_A_PRICE.includes(house.price_basis) ? house.price : null;
  }

  /* Monthly cost for a house. parts.tax is null when the tax rate isn't known. */
  function monthly(house, s, data) {
    const price = realPrice(house);
    if (!price) return null;
    const l = loanFor(price, s, data);
    const parts = { loan: round(payment(l.loan, Number(s.ratePct) || 0, YEARS)), mi: l.mi, tax: null, insurance: 0, flood: 0 };
    const notes = l.notes.slice();
    const rate = taxRate(house, s, data);
    let firstYearTax = null;
    if (rate) {
      const school = data.tax.school_mills;
      const h = data.homestead;
      const nonSchoolExempt = h.non_school[h.estimate_year];
      const yearly = (Math.max(0, price - h.school) * school) / 1000 +
                     (Math.max(0, price - nonSchoolExempt) * (rate.mills - school)) / 1000;
      parts.tax = round(yearly / 12);
      firstYearTax = round((price * rate.mills) / 1000 / 12);
      if (rate.note) notes.push(rate.note);
    } else {
      notes.push("Property tax not included: no tax rate loaded for this city. Add one under Costs and help.");
    }
    const county = countyOf(house);
    const insuranceYear = s.insuranceYear != null && s.insuranceYear !== "" ? Number(s.insuranceYear)
      : (data.insurance[county] != null ? data.insurance[county] : data.insurance["Miami-Dade"]);
    parts.insurance = round(insuranceYear / 12);
    parts.flood = round((Number(s.floodYear) || 0) / 12);
    const total = parts.loan + parts.mi + (parts.tax || 0) + parts.insurance + parts.flood;
    return { down: l.down, loan: l.loan, rate: Number(s.ratePct) || 0, parts, total, firstYearTax,
             taxRate: rate, warnings: l.warnings, notes };
  }

  function cashToClose(price, s, data) {
    const l = loanFor(price, s, data);
    const c = data.closing;
    const taxes = round((l.loan * (c.mortgage_stamps_pct + c.intangible_pct)) / 100);
    const other = round(Number(s.otherClosing) || 0);
    return { down: l.down, taxes, other, total: l.down + taxes + other };
  }

  /* ----- phones and messages ----- */
  const usable = (c) => (c && Array.isArray(c.phones) ? c.phones.filter((p) => p && /^\d{10}$/.test(p.number)) : []);

  function mobileNumber(contact) {
    const p = usable(contact).find((x) => /mobile|cell/i.test(x.type || ""));
    return p ? p.number : null;
  }

  function callNumber(agent, office) {
    for (const c of [agent, office]) {
      const p = usable(c).find((x) => !/fax/i.test(x.type || ""));
      if (p) return p.number;
    }
    return null;
  }

  const formatPhone = (n) => `(${n.slice(0, 3)}) ${n.slice(3, 6)}-${n.slice(6)}`;
  const telHref = (n) => `tel:+1${n}`;
  const smsHref = (n, body, ios) => `sms:+1${n}${ios ? "&" : "?"}body=${encodeURIComponent(body)}`;
  const mailtoHref = (to, subject, body) =>
    `mailto:${String(to || "").trim()}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  /* iPhone, or an iPad (which reports itself as a Mac but has a touch screen). */
  function isIOS(ua, touchPoints) {
    return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
  }

  function money(n) {
    return "$" + round(n).toLocaleString("en-US");
  }

  function firstName(name) {
    const w = String(name || "").trim().split(/\s+/)[0] || "";
    return w === w.toUpperCase() ? w.charAt(0) + w.slice(1).toLowerCase() : w;
  }

  function properName(name) {
    return String(name || "").trim().split(/\s+/).map((w) => (w === w.toUpperCase() && w.length > 2 ? w.charAt(0) + w.slice(1).toLowerCase() : w)).join(" ");
  }

  function listingAgentDraft(h, yourName) {
    const first = h.agent && firstName(h.agent.name);
    const label = priceLabel(h);
    const price = !h.price ? "" : !label || label === "list price" ? `, listed at ${money(h.price)}` : `, with a ${money(h.price)} ${label}`;
    const sign = String(yourName || "").trim();
    return `Hi${first ? " " + first : ""}, I saw ${h.street}, ${h.city}${price}. Is it still available? ` +
      `I'd like to schedule a showing. Thank you${sign ? ", " + sign : "."}`;
  }

  function daysSince(isoDate, today) {
    if (!isoDate) return null;
    const start = new Date(isoDate + "T00:00:00");
    const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const d = Math.round((t - start) / 86400000);
    return d >= 0 ? d : null;
  }

  function myAgentEmail(h, s, today) {
    today = today || new Date();
    const subject = `${h.street}, ${h.city} ${h.zip || ""}`.trim();
    const facts = [
      h.price ? `${money(h.price)} ${priceLabel(h) || "list price"}` : "",
      h.beds != null && h.baths != null ? `${h.beds} bd / ${h.baths} ba` : "",
      h.sqft ? `${Number(h.sqft).toLocaleString("en-US")} sq ft` : "",
      h.year_built ? `built ${h.year_built}` : "",
    ].filter(Boolean).join(", ");
    const days = daysSince(h.list_date, today);
    const status = [
      h.hoa === "none" ? "No HOA" : h.hoa === "unknown" ? "HOA unknown" : "",
      days != null ? `listed ${days} day${days === 1 ? "" : "s"} ago` : "",
    ].filter(Boolean).join(", ");
    const agentLine = h.agent && h.agent.name
      ? `Listing agent: ${properName(h.agent.name)}${h.office && h.office.name ? ", " + h.office.name : ""}` : "";
    const phone = h.agent ? callNumber(h.agent, null) : null;
    const reach = [phone ? formatPhone(phone) : "", h.agent && h.agent.email ? h.agent.email : ""].filter(Boolean).join(" | ");
    const link = (h.links && (h.links.realtor || Object.values(h.links)[0])) || "";
    const first = firstName(s.myAgentName);
    const sign = String(s.yourName || "").trim();
    const block = (lines) => lines.filter(Boolean).join("\n");
    const sections = [
      `Hi${first ? " " + first : ""},`,
      "Could we look at this one?",
      block([`${h.street}, ${h.city}, FL ${h.zip || ""}`.trim(), facts, status]),
      block([agentLine, reach, link ? `Listing: ${link}` : ""]),
      block([sign ? "Thanks," : "Thanks", sign]),
    ].filter(Boolean);
    const body = sections.join("\n\n");
    return { subject, body, href: mailtoHref(s.myAgentEmail, subject, body) };
  }

  /* ----- help programs ----- */
  function programsFor(house, data) {
    const county = countyOf(house);
    const city = words(house.city);
    return data.programs
      .filter((p) => p.counties.includes(county))
      .filter((p) => !p.cities || p.cities.some((c) => words(c) === city))
      .filter((p) => !p.price_cap || !house.price || house.price <= p.price_cap)
      .map((p) => ({ ...p, confirmCap: Boolean(p.price_cap_low && house.price && house.price > p.price_cap_low) }));
  }

  function median(values) {
    const v = values.filter((x) => typeof x === "number" && !isNaN(x)).sort((a, b) => a - b);
    if (!v.length) return null;
    const mid = Math.floor(v.length / 2);
    return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
  }

  return {
    defaults, payment, priceLabel, realPrice, monthly, cashToClose, taxRate, loanFor,
    mobileNumber, callNumber, formatPhone, telHref, smsHref, mailtoHref, isIOS,
    listingAgentDraft, myAgentEmail, programsFor, money, median, firstName, properName, daysSince,
  };
});
