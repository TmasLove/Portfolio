/* The search box: turns what you type into a test for each house. No page code here, so it can
   be tested with Node (tests/js/search.test.js). In the browser it is window.HouseSearch.

   People type places the way they'd write an address: "North Miami, FL", "Miami, FL 33138".
   The state and punctuation are dropped, and a zip at the end is matched on its own. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.HouseSearch = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const words = (s) => String(s || "").toLowerCase().replace(/[-,.;#]/g, " ").split(/\s+/).filter(Boolean).join(" ");
  const zip5 = (h) => String(h.zip || "").slice(0, 5);

  /* "North Miami, FL 33161" -> { place: "north miami", zip: "33161" } */
  function parse(text) {
    let place = words(text).replace(/(?:^|\s)(usa|united states)$/, "").trim();
    let zip = "";
    const z = /(?:^|\s)(\d{5})(?:\s\d{4})?$/.exec(place);
    if (z) { zip = z[1]; place = place.slice(0, z.index).trim(); }
    place = place.replace(/(?:^|\s)(fl|florida)$/, "").trim();
    return { place, zip };
  }

  /* Returns null when the text doesn't narrow anything down. A known city or neighborhood
     matches exactly, so "Miami" doesn't pull in "North Miami"; anything else matches part of
     the street, city, neighborhood or zip. */
  function matcher(text, houses) {
    const all = words(text);
    const { place, zip } = parse(text);
    if (!place && !zip) return null;
    const hay = (h) => words(`${h.street} ${h.city} ${h.area} ${h.zip}`);
    // Five digits with no zip like it in the list is a house number: 14140 NE 10th Ave.
    if (zip && !place && !houses.some((h) => zip5(h) === zip)) return (h) => hay(h).includes(all);
    let byPlace = null;
    if (place) {
      const exact = (h) => words(h.city) === place || words(h.area) === place;
      byPlace = houses.some(exact) ? exact : (h) => hay(h).includes(place);
    }
    if (!zip) return byPlace;
    return byPlace ? (h) => zip5(h) === zip && byPlace(h) : (h) => zip5(h) === zip;
  }

  return { words, parse, matcher };
});
