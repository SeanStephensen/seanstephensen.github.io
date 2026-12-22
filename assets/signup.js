// Mailing list form: ask for at least one topic before it is sent. "All topics" ticks and
// locks the others (locked boxes aren't sent, so only the All topics tag is).
(() => {
  const form = document.querySelector("form.signup");
  const boxes = [...form.querySelectorAll('input[name="tags[]"]')];
  const all = form.querySelector(".all input");
  const single = boxes.filter(b => b !== all);
  let before = [];
  const check = () => boxes[0].setCustomValidity(boxes.some(b => b.checked) ? "" : "Pick at least one topic.");
  single.forEach(b => b.addEventListener("change", check));
  if (all) all.addEventListener("change", () => {
    if (all.checked) before = single.map(b => b.checked);
    single.forEach((b, i) => { b.checked = all.checked || before[i]; b.disabled = all.checked; });
    check();
  });
  addEventListener("pageshow", () => {   // the browser may restore ticks on Back
    if (all && all.checked) single.forEach(b => { b.checked = true; b.disabled = true; });
    check();
  });
})();
