/* Small progressive enhancements. Everything still works without JS. */
(() => {
  const root = document.documentElement
  const saved = localStorage.getItem("sc-theme")
  if (saved) root.dataset.theme = saved

  const toggle = document.querySelector("[data-theme-toggle]")
  if (toggle) {
    toggle.addEventListener("click", () => {
      const next = root.dataset.theme === "light" ? "dark" : "light"
      root.dataset.theme = next
      localStorage.setItem("sc-theme", next)
      toggle.textContent = next === "light" ? "dark mode" : "light mode"
    })
    if (root.dataset.theme === "light") toggle.textContent = "dark mode"
  }

  document.querySelectorAll(".copy").forEach((button) => {
    button.addEventListener("click", async () => {
      const block = button.closest("pre")
      const code = block?.querySelector("code")?.textContent || ""
      try {
        await navigator.clipboard.writeText(code)
        button.textContent = "copied"
      } catch {
        button.textContent = "select + copy"
      }
      setTimeout(() => { button.textContent = "copy" }, 1600)
    })
  })

  const links = [...document.querySelectorAll(".sidebar a[href^='#']")]
  if ("IntersectionObserver" in window && links.length) {
    const byId = new Map(links.map((a) => [a.getAttribute("href").slice(1), a]))
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((e) => e.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
      if (!visible) return
      links.forEach((a) => a.classList.remove("active"))
      byId.get(visible.target.id)?.classList.add("active")
    }, { rootMargin: "-90px 0px -65% 0px", threshold: [0, .25, .6] })
    document.querySelectorAll("section.block[id]").forEach((s) => observer.observe(s))
  }
})()
