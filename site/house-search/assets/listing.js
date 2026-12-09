/* One house's page inside the app, and the swipeable photo strip the cards use too.
   window.Listing. Needs window.Costs. Nothing here sends a message: the Text, Call and Email
   buttons only open your phone's own app with a draft you can edit and send yourself. */
(function () {
  "use strict";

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
  function icon(path) {
    const t = document.createElement("template");
    t.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
    return t.content.firstChild;
  }
  const ICON = {
    left: '<path d="M15 5l-7 7 7 7"/>',
    right: '<path d="M9 5l7 7-7 7"/>',
    text: '<path d="M4 5h16v11H9l-5 4z"/>',
    call: '<path d="M6.5 3h3l1.5 4.5-2 1.5a11 11 0 0 0 6 6l1.5-2 4.5 1.5v3a2 2 0 0 1-2 2A17 17 0 0 1 4.5 5a2 2 0 0 1 2-2z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5l8.5 6 8.5-6"/>',
    send: '<path d="M4 12l16-8-6 17-3-7z"/><path d="M11 14l9-10"/>',
    map: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  };
  const https = (u) => (/^https:\/\//.test(u || "") ? u : null);
  const money = (n) => window.Costs.money(n);
  const num = (n) => Math.round(n).toLocaleString("en-US");

  /* ---------- photo strip ----------
     Native swipe (CSS scroll snap). Only the photo in view and its neighbours load, so a list
     of a hundred cards doesn't fetch a thousand photos. */
  function strip(photos, opts) {
    const o = opts || {};
    const track = el("div", { class: "strip-track", tabindex: o.focusable ? "0" : null, "aria-label": o.label || null });
    const slides = photos.map((url, i) => el("div", { class: "slide", "data-i": String(i) }));
    track.append(...slides);
    const counter = photos.length > 1 ? el("span", { class: "strip-count", "aria-hidden": "true" }) : null;
    let index = 0;

    function fill(i) {
      const s = slides[i];
      if (!s || s.firstChild) return;
      s.append(el("img", { src: photos[i], alt: `${o.alt || "Photo"} (${i + 1} of ${photos.length})`, decoding: "async",
        referrerpolicy: "no-referrer", draggable: "false", loading: i === 0 && o.lazy ? "lazy" : null }));
    }
    function step() {
      const first = slides[0];
      return first ? first.getBoundingClientRect().width : track.clientWidth;
    }
    function update() {
      const w = step() || 1;
      index = Math.min(slides.length - 1, Math.max(0, Math.round(track.scrollLeft / w)));
      const ahead = o.ahead || 1;
      for (let i = index - 1; i <= index + ahead; i++) fill(i);
      if (counter) counter.textContent = `${index + 1} / ${photos.length}`;
      if (prev) prev.disabled = index === 0;
      if (next) next.disabled = index >= slides.length - 1;
    }
    function go(delta) {
      track.scrollBy({ left: delta * step(), behavior: "smooth" });
    }

    let prev = null, next = null;
    if (photos.length > 1) {
      prev = el("button", { type: "button", class: "strip-arrow prev", "aria-label": "Previous photo",
        onclick: (e) => { e.stopPropagation(); go(-1); } }, icon(ICON.left));
      next = el("button", { type: "button", class: "strip-arrow next", "aria-label": "Next photo",
        onclick: (e) => { e.stopPropagation(); go(1); } }, icon(ICON.right));
    }
    let queued = false;
    track.addEventListener("scroll", () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; update(); });
    }, { passive: true });
    track.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
    });
    // On a Mac, load the next photo as soon as the pointer is over the card, so the arrow is instant.
    const box = el("div", { class: "strip" + (o.className ? " " + o.className : "") }, track, prev, next, counter);
    box.addEventListener("pointerenter", () => fill(index + 1), { once: true });
    if (o.onOpen) {
      track.addEventListener("click", (e) => {
        const slide = e.target.closest(".slide");
        if (slide) o.onOpen(Number(slide.dataset.i));
      });
    }
    fill(0);
    if (!o.lazy) for (let i = 1; i <= (o.ahead || 1); i++) fill(i);
    if (counter) counter.textContent = `1 / ${photos.length}`;
    if (prev) prev.disabled = true;
    box.jumpTo = (i) => {
      for (let j = i - 1; j <= i + 1; j++) fill(j);
      requestAnimationFrame(() => { track.scrollLeft = i * step(); update(); });
    };
    return box;
  }

  /* Full-screen photos, opened from the gallery. */
  function lightbox(photos, alt) {
    const dialog = el("dialog", { class: "lightbox", "aria-label": "Photos" });
    const s = strip(photos, { alt, focusable: true, ahead: 1, className: "big", label: "Photos, use the arrow keys" });
    const close = el("button", { type: "button", class: "lb-close", onclick: () => dialog.close() }, "Close");
    dialog.append(close, s);
    dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener("close", () => dialog.remove());
    return {
      open(i) {
        document.body.append(dialog);
        dialog.showModal();
        s.jumpTo(i);
        s.querySelector(".strip-track").focus({ preventScroll: true });
      },
    };
  }

  function gallery(h, street) {
    const photos = (h.photos && h.photos.length ? h.photos : [h.photo]).filter(https);
    if (!photos.length) return el("div", { class: "lp-nophotos" }, "No photos on this listing");
    const alt = "Photo of " + street;
    const canFullscreen = typeof HTMLDialogElement === "function";
    return strip(photos, { alt, ahead: 2, className: "lp-gallery", label: "Photos",
      onOpen: canFullscreen ? (i) => lightbox(photos, alt).open(i) : null });
  }

  /* ---------- sections ---------- */
  function section(title, ...kids) {
    return el("section", { class: "lp-sec" }, el("h2", {}, title), ...kids);
  }

  function costBox(h, ctx) {
    const C = window.Costs;
    if (!ctx.data || !ctx.settings) return null;
    const m = C.monthly(h, ctx.settings, ctx.data);
    const why = { opening_bid: "The price shown is the auction's opening bid. The final price comes from bidding, so there's no monthly estimate.",
                  assessed: "The listing says the price shown is the county's assessed value, not the expected sale price, so there's no monthly estimate." }[h.price_basis];
    if (!m) return el("section", { class: "lp-box" }, el("h2", {}, "Monthly cost"), el("p", { class: "lp-muted" }, why || "No price on this listing yet, so no estimate."));
    const s = ctx.settings, d = ctx.data;
    const loanName = { fha: "FHA loan", conventional: "Conventional loan", other: "Loan" }[s.loanType] || "Loan";
    const row = (label, value, sub) => el("div", { class: "cost-row" },
      el("span", {}, label, sub && el("small", {}, sub)), el("b", {}, value));
    const county = h.county || "Miami-Dade";
    const insuranceDefault = s.insuranceYear == null || s.insuranceYear === "";
    const rows = [
      row("Loan payment", money(m.parts.loan), `${loanName}, ${m.rate}% for 30 years on ${money(m.loan)}`),
      s.loanType !== "other" && row("Mortgage insurance", m.parts.mi ? money(m.parts.mi) : "Not included",
        s.loanType === "fha" ? "FHA's yearly premium, first-year estimate" : "From your lender's quote"),
      row("Property tax", m.parts.tax == null ? "Not included" : money(m.parts.tax),
        m.parts.tax == null ? "No tax rate loaded for this city" : "With homestead, from 2028"),
      row("Homeowners insurance", money(m.parts.insurance), insuranceDefault ? `${county} average with wind` : "Your number"),
      row("Flood insurance", m.parts.flood ? money(m.parts.flood) : "$0", m.parts.flood ? "Your number" : "Add a quote if it's in a flood zone"),
    ];
    const cash = C.cashToClose(h.price, s, d);
    const first = m.firstYearTax != null
      ? el("p", { class: "lp-note" }, `Before homestead (your first tax bill): property tax about ${money(m.firstYearTax)} a month, so about ${money(m.total - m.parts.tax + m.firstYearTax)} a month in all.`)
      : null;
    return el("section", { class: "lp-box", "aria-labelledby": "costtitle" },
      el("h2", { id: "costtitle" }, "Monthly cost"),
      el("p", { class: "lp-total" }, "About ", el("b", {}, money(m.total)), " a month"),
      m.warnings.map((w) => el("p", { class: "lp-warn" }, w)),
      el("div", { class: "cost-rows" }, rows),
      first,
      el("div", { class: "cost-cash" },
        row("Cash to close, about", money(cash.total),
          `${money(cash.down)} down + ${money(cash.taxes)} Florida mortgage taxes` + (cash.other ? ` + ${money(cash.other)} other costs` : ". Add your lender's other closing costs"))),
      m.notes.map((n) => el("p", { class: "lp-note" }, n)),
      el("p", { class: "lp-links" },
        el("a", { href: "#/help" }, "Change these numbers"), " · ",
        el("a", { href: d.links.fema, target: "_blank", rel: "noopener noreferrer" }, "Check the flood zone (FEMA)")));
  }

  function agentBox(h, ctx) {
    const C = window.Costs;
    const auction = h.sale_type && h.sale_type !== "regular";
    if (auction && h.links && https(h.links.auction_com)) {
      return el("section", { class: "lp-box" }, el("h2", {}, "Auction"),
        el("p", {}, "This one sells at auction, so there's no listing agent. Bidding and the terms are on Auction.com."),
        el("a", { class: "btn", href: h.links.auction_com, target: "_blank", rel: "noopener noreferrer" }, "Auction details on Auction.com"));
    }
    const a = h.agent, office = h.office;
    const auctionNote = auction && el("p", { class: "lp-note" }, "This one sells at auction. Ask the agent how bidding works, the deposit, and whether a loan is allowed.");
    if (!a && !office) {
      return el("section", { class: "lp-box" }, el("h2", {}, "Listing agent"),
        el("p", { class: "lp-muted" }, h.photos && h.photos.length ? "No agent contact on this listing." : "More details arrive with the next search."),
        auctionNote);
    }
    const s = ctx.settings || {};
    const draft = C.listingAgentDraft(h, s.yourName);
    const subject = `${h.street}, ${h.city} ${h.zip || ""}`.trim();
    const mobile = a && C.mobileNumber(a);
    const call = C.callNumber(a, office);
    const email = (a && a.email) || "";
    const buttons = [];
    if (mobile) buttons.push(el("a", { class: "btn", href: C.smsHref(mobile, draft, ctx.ios) }, icon(ICON.text), "Text"));
    if (call) buttons.push(el("a", { class: "btn", href: C.telHref(call) }, icon(ICON.call), "Call"));
    if (email) buttons.push(el("a", { class: "btn", href: C.mailtoHref(email, subject, draft) }, icon(ICON.mail), "Email"));
    let copied = null;
    if (s.myAgentEmail) {
      const mine = C.myAgentEmail(h, s);
      copied = el("p", { class: "lp-copied", role: "status" });
      buttons.push(el("a", { class: "btn primary", href: mine.href, onclick: () => {
        // The mail app opens with the message filled in. Some (Gmail, for one) drop the body,
        // so it's also on the clipboard to paste.
        if (navigator.clipboard) navigator.clipboard.writeText(mine.body).then(() => {
          copied.textContent = "Copied, in case your mail app opens it blank.";
          setTimeout(() => { copied.textContent = ""; }, 4000);
        }).catch(() => {});
      } }, icon(ICON.send), "Send to my agent"));
    }
    const lines = [
      a && a.name && el("p", { class: "lp-agent" }, C.properName(a.name)),
      office && office.name && el("p", { class: "lp-muted" }, office.name),
      call && el("p", { class: "lp-muted" }, C.formatPhone(call)),
    ];
    return el("section", { class: "lp-box", "aria-labelledby": "agenttitle" },
      el("h2", { id: "agenttitle" }, "Listing agent"),
      lines,
      auctionNote,
      buttons.length ? el("div", { class: "lp-buttons" }, buttons) : el("p", { class: "lp-muted" }, "No phone or email on this listing."),
      copied,
      el("p", { class: "lp-note" }, "Text and Email open your phone's app with a message ready to edit. Nothing is sent until you press send."),
      !s.myAgentEmail && el("p", { class: "lp-note" }, "Add your own agent's email under ", el("a", { href: "#/help" }, "Costs and help"), " to get a Send to my agent button."),
      el("p", { class: "lp-note" }, "If a listing agent asks you to sign a buyer agreement before a showing, that makes them your agent too. Check with your own agent first. ",
        el("a", { href: ctx.data ? ctx.data.links.nar_faq : "https://www.nar.realtor/the-facts/nar-settlement-faqs", target: "_blank", rel: "noopener noreferrer" }, "NAR's rules")));
  }

  function helpBox(h, ctx) {
    if (!ctx.data) return null;
    const list = window.Costs.programsFor(h, ctx.data);
    if (!list.length) return null;
    const items = list.map((p) => {
      const flags = [];
      if (p.checked === false) flags.push(el("span", { class: "tag warn" }, "Not checked yet"));
      else if (p.open === false) flags.push(el("span", { class: "tag bad" }, "Closed right now"));
      if (p.confirmCap) flags.push(el("span", { class: "tag warn" }, "Confirm the price cap"));
      if (p.cities && !p.info_only) flags.push(el("span", { class: "tag" }, `If the address is inside ${p.cities[0]} city limits`));
      return el("li", { class: "lp-prog" },
        el("b", {}, p.name), " ", flags,
        p.gives.length ? el("span", { class: "lp-muted" }, p.gives[0]) : el("span", { class: "lp-muted" }, p.status));
    });
    return section("Help that could fit this house",
      el("ul", { class: "lp-progs" }, items),
      el("p", { class: "lp-note" }, "Matched on the county, city and price only. Income and other rules are on the ",
        el("a", { href: "#/help" }, "Costs and help"), " page."));
  }

  /* ---------- the page ---------- */
  function render(h, ctx) {
    const street = (h.street || "").trim() || "Address not shown on listing";
    const place = `${h.city || h.area || ""}, FL ${h.zip || ""}`.trim();
    const heart = el("button", { type: "button", class: "lp-heart", "aria-pressed": String(!!h.favorite),
      onclick: () => ctx.setFlag(h, "favorite", !h.favorite) }, icon(ICON.heart), h.favorite ? "Saved" : "Save");
    const hide = el("button", { type: "button", class: "linkbtn", onclick: () => ctx.setFlag(h, "hidden", !h.hidden) }, h.hidden ? "Unhide" : "Hide");
    const back = el("button", { type: "button", class: "btn back", onclick: ctx.back }, icon(ICON.left), "Back to list");
    const basis = window.Costs.priceLabel(h);

    const facts = [
      h.beds != null && el("span", {}, el("b", {}, String(h.beds)), " beds"),
      h.baths != null && el("span", {}, el("b", {}, String(h.baths)), " baths"),
      h.sqft && el("span", {}, el("b", {}, num(h.sqft)), " sq ft"),
      h.lot_sqft && el("span", {}, el("b", {}, num(h.lot_sqft)), " sq ft lot"),
      h.year_built && el("span", {}, "Built ", el("b", {}, String(h.year_built))),
    ];
    const days = window.Costs.daysSince(h.list_date, new Date());
    const head = el("section", { class: "lp-head" },
      el("div", { class: "lp-price" }, h.price ? money(h.price) : "No price yet", basis && el("small", {}, basis)),
      h.price_cut && h.previous_price && el("p", { class: "was" }, "Down from " + money(h.previous_price)),
      el("div", { class: "lp-facts" }, facts),
      el("h1", { class: "lp-addr" }, street, el("span", {}, place)),
      el("div", { class: "tags" }, ctx.tags(h)),
      days != null && el("p", { class: "lp-muted" }, days === 0 ? "Listed today" : `On the market ${days} day${days === 1 ? "" : "s"}`));

    const about = h.description
      ? section("About this house", el("p", { class: "lp-desc" }, h.description))
      : (!h.photos || !h.photos.length) ? section("About this house", el("p", { class: "lp-muted" }, "More details arrive with the next search.")) : null;

    const address = `${h.street}, ${h.city || ""}, FL ${h.zip || ""}`;
    const maps = ctx.ios
      ? `https://maps.apple.com/?q=${encodeURIComponent(address)}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
    const where = section("Location",
      el("p", { class: "lp-muted" }, [h.area, h.side ? (h.side === "east" ? "East of I-95" : "West of I-95") : ""].filter(Boolean).join(" · ")),
      h.street && el("a", { class: "btn", href: maps, target: "_blank", rel: "noopener noreferrer" }, icon(ICON.map), ctx.ios ? "Open in Apple Maps" : "Open in Google Maps"));

    const realtor = h.links && https(h.links.realtor);
    const sourceLine = el("p", { class: "lp-source" },
      realtor ? ["Listing source: ", el("a", { href: realtor, target: "_blank", rel: "noopener noreferrer" }, "Realtor.com")] : "Listing source: Auction.com",
      h.broker ? `. Listed by ${h.broker}.` : "");

    return el("article", { class: "lp", "aria-label": street },
      el("div", { class: "wide lp-bar" }, back, el("div", { class: "lp-actions" }, heart, hide)),
      el("div", { class: "wide" }, gallery(h, street)),
      el("div", { class: "wide lp-grid" },
        head,
        el("div", { class: "lp-side" }, costBox(h, ctx), agentBox(h, ctx)),
        helpBox(h, ctx), about, where, sourceLine));
  }

  window.Listing = { render, strip };
})();
