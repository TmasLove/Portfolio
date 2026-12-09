/* Map with price pins: Leaflet 1.9.4 (BSD-2, assets/leaflet/LICENSE) and OpenStreetMap tiles.

   Zoomed out, each house is a small dot (drawn on one canvas, so a thousand stay fast). From
   zoom 14 in, the houses in view become price pins. Tapping either shows a preview card; tapping
   the card opens the house's page. window.HouseMap */
(function () {
  "use strict";

  const PIN_ZOOM = 14;
  const START = { center: [25.85, -80.21], zoom: 11 };
  const VIEW_KEY = "house-search-map";
  let map, renderer, dots, pins, preview, onOpen, current = [];

  function make(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  const short = (p) => (p == null ? "?" : p >= 1e6 ? "$" + (p / 1e6).toFixed(1) + "M" : "$" + Math.round(p / 1000) + "k");
  const https = (u) => (/^https:\/\//.test(u || "") ? u : null);

  function savedView() {
    try { return JSON.parse(sessionStorage.getItem(VIEW_KEY) || "null"); } catch (e) { return null; }
  }

  function init(container, options) {
    if (map) return;
    onOpen = options.onOpen;
    const view = savedView() || START;
    map = L.map(container, { zoomControl: true, attributionControl: true }).setView(view.center, view.zoom);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      // OpenStreetMap asks web pages to send a Referer; this sends only the site's name, not the page.
      referrerPolicy: "strict-origin-when-cross-origin",
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
    }).addTo(map);
    renderer = L.canvas({ padding: 0.3 });
    dots = L.layerGroup().addTo(map);
    pins = L.layerGroup().addTo(map);

    preview = make("div", "mappreview");
    preview.hidden = true;
    container.append(preview);
    L.DomEvent.disableClickPropagation(preview);
    L.DomEvent.disableScrollPropagation(preview);

    map.on("moveend", () => {
      draw();
      sessionStorage.setItem(VIEW_KEY, JSON.stringify({ center: map.getCenter(), zoom: map.getZoom() }));
    });
    map.on("click", hidePreview);
  }

  function fit() {
    if (!map || !current.length) return;
    const bounds = L.latLngBounds(current.map((h) => [h.lat, h.lon]));
    map.fitBounds(bounds, { padding: [28, 28], maxZoom: 16 });
  }

  /* houses: what the list shows. fit: zoom to them (first visit, or the search text changed). */
  function show(houses, fitToThem) {
    current = houses.filter((h) => h.lat != null && h.lon != null);
    if (!map) return;
    if (preview.dataset.key && !current.some((h) => h.key === preview.dataset.key)) hidePreview();
    if (fitToThem) fit();
    draw();
  }

  function pick(h) {
    return (e) => { L.DomEvent.stop(e); openPreview(h); };
  }

  function draw() {
    if (!map) return;
    dots.clearLayers();
    pins.clearLayers();
    const selected = preview.dataset.key;
    if (map.getZoom() < PIN_ZOOM) {
      for (const h of current) {
        L.circleMarker([h.lat, h.lon], {
          renderer, radius: h.key === selected ? 9 : 6, weight: 1.5, color: "#fff", opacity: 1,
          fillColor: h.key === selected ? "#161616" : h.favorite ? "#4A54DC" : "#2F2F2F", fillOpacity: 0.95,
        }).on("click", pick(h)).addTo(dots);
      }
      return;
    }
    const inView = map.getBounds().pad(0.25);
    for (const h of current) {
      if (!inView.contains([h.lat, h.lon])) continue;
      const cls = "pin" + (h.favorite ? " fav" : "") + (h.key === selected ? " on" : "");
      const icon = L.divIcon({ className: cls, html: "<span>" + (h.price && !window.Costs.realPrice(h) ? "Auction" : short(h.price)) + "</span>", iconSize: null });
      L.marker([h.lat, h.lon], { icon, title: h.street || "", alt: h.street || "", riseOnHover: true,
        zIndexOffset: h.key === selected ? 1000 : 0 }).on("click", pick(h)).addTo(pins);
    }
  }

  function openPreview(h) {
    const photo = https((h.photos && h.photos[0]) || h.photo);
    const box = make("button", "mp-open");
    box.type = "button";
    box.setAttribute("aria-label", "Open " + (h.street || "this house"));
    if (photo) {
      const img = make("img");
      img.src = photo; img.alt = ""; img.referrerPolicy = "no-referrer"; img.decoding = "async";
      box.append(img);
    } else {
      box.append(make("span", "mp-nophoto", "No photo"));
    }
    const text = make("span", "mp-text");
    const label = window.Costs.priceLabel(h);
    text.append(make("b", "mp-price", h.price ? window.Costs.money(h.price) + (label && label !== "list price" ? " " + label : "") : "No price yet"));
    const facts = [h.beds != null ? h.beds + " bd" : "", h.baths != null ? h.baths + " ba" : "",
                   h.sqft ? Number(h.sqft).toLocaleString("en-US") + " sq ft" : ""].filter(Boolean).join(" · ");
    if (facts) text.append(make("span", "mp-facts", facts));
    text.append(make("span", "mp-addr", h.street || "Address not shown"));
    text.append(make("span", "mp-city", [h.area || h.city, h.zip].filter(Boolean).join(" ")));
    box.append(text);
    box.addEventListener("click", () => onOpen(h));
    const close = make("button", "mp-x", "×");
    close.type = "button";
    close.setAttribute("aria-label", "Close preview");
    close.addEventListener("click", hidePreview);
    preview.replaceChildren(box, close);
    preview.dataset.key = h.key;
    preview.hidden = false;
    draw();
  }

  function hidePreview() {
    if (!preview || preview.hidden) return;
    preview.hidden = true;
    delete preview.dataset.key;
    draw();
  }

  window.HouseMap = {
    init, show, hidePreview,
    ready: () => Boolean(map),
    hasSavedView: () => Boolean(savedView()),
    invalidate: () => { if (map) map.invalidateSize(); },
  };
})();
