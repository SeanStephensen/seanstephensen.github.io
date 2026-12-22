// Where saved favourites live: in the visitor's own browser.
const FavouriteStore = (() => {
  const KEY = 'performers-favourites-v1'; let items = {};
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const write = () => { try { localStorage.setItem(KEY, JSON.stringify(items)); return true; } catch { return false; } };
  return {
    load(onChange) { items = Object.assign(read(), items); onChange(Object.fromEntries(Object.entries(items).map(([id, m]) => [id, m.item]))); },
    // Resolves to 'browser' or 'nowhere'.
    async save(id, item) { items = Object.assign(read(), items); items[id] = { item }; return write() ? 'browser' : 'nowhere'; },
    async remove(id) { delete items[id]; write(); }
  };
})();
