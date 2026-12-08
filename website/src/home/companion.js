

(() => {
  "use strict";


  const companion = document.getElementById("feature-boards");
  if (!companion) return;

  function initCompanion(root) {
    const buttons = [...root.querySelectorAll("[data-ht-mode]")];
    const modeCopy = root.querySelector("[data-ht-mode-copy]");
    const pin = root.querySelector("[data-ht-pin]");
    const pinCopy = root.querySelector("[data-ht-pin-copy]");
    const pinnedCard = root.querySelector("[data-ht-pinned]");
    const browserExamples = {
      ask: ["Which motor helps on steep climbs?", "“A mid-drive motor uses the bike’s gears to keep pulling at low speed.”"],
      do: ["Compare the bikes in the shortlist.", "Your agent gets its own tab on this site. You keep this page open."],
    };

    function setExample(node, title, body) {
      const label = document.createElement("strong");
      label.textContent = title;
      node.replaceChildren(label, body);
    }

    for (const button of buttons) {
      button.addEventListener("click", () => {
        for (const option of buttons) option.setAttribute("aria-pressed", String(option === button));
        setExample(modeCopy, ...browserExamples[button.dataset.htMode]);
      });
    }

    pin.addEventListener("click", () => {
      const pinned = pinnedCard.hidden;
      pinnedCard.hidden = !pinned;
      setExample(pinCopy, "Stock watch", pinned ? "Answer card pinned." : "6 items are low in stock");
      pin.textContent = pinned ? "Remove pin" : "Pin to board";
    });
  }

  const screenshots = {
    sharing: ["Shared with · Hydor Projects", "Hydor project overview showing documents, sessions, and the Shared with list."],
    browser: ["Hydor Browser", "Hydor’s desktop Browser with the e-bike review, grouped tabs and Ask in the toolbar."],
    boards: ["Hydor Boards", "A Hydor board with key shop metrics, a daily sales chart and the weather forecast."],
  };

  function openScreenshot(root, button, src, title, alt) {
    if (typeof window.showHydorImage === "function") {
      // A host viewer may live outside the native sharing dialog’s top layer.
      button.closest("dialog")?.close();
      window.showHydorImage(src, alt, title);
      return;
    }

    let viewer = root.querySelector(".ht-image-dialog");
    if (!viewer) {
      viewer = document.createElement("dialog");
      viewer.className = "ht-dialog ht-image-dialog";
      viewer.setAttribute("aria-label", "Hydor screenshot");
      viewer.innerHTML = `
        <header class="ht-dialog-head">
          <h3></h3>
          <form method="dialog"><button class="ht-close" type="submit" aria-label="Close screenshot">×</button></form>
        </header>
        <img alt="">
      `;
      root.append(viewer);
    }
    viewer.setAttribute("aria-label", title);
    viewer.querySelector("h3").textContent = title;
    const img = viewer.querySelector("img");
    img.alt = alt;
    img.src = src;
    viewer.showModal();
  }

  // Original Hydor screenshots from previous.html, stored inline for offline previews.
  const sources = {
    browser: "/img/app-browser.webp",
    boards: "/img/app-boards.webp",
  };


  if (companion) initCompanion(companion);

  for (const root of [companion]) {
    for (const img of root.querySelectorAll("[data-ht-image]")) {
      img.src = sources[img.dataset.htImage];
    }
    for (const button of root.querySelectorAll("[data-ht-shot]")) {
      button.addEventListener("click", () => {
        const key = button.dataset.htShot;
        openScreenshot(root, button, sources[key], ...screenshots[key]);
      });
    }
  }
})();
