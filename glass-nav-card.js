/*
 * Glass Nav Card — barre de navigation flottante en verre pour Home Assistant.
 * https://github.com/mrcouscous49-ui/glass-nav-card
 */

const VERSION = "0.4.0";
const DEFAULT_ACCENT = [212, 232, 138];

const STRINGS = {
  fr: {
    color: "Couleur d'accent",
    blur: "Flou de l'arrière-plan",
    opacity: "Opacité du verre",
    title: "Titre du menu",
    nav_placeholder: "Barre de navigation Glass : elle s'affiche sur le bord de l'écran (cette case n'est visible qu'en mode édition).",
    nav_icon: "Icône du menu",
    edit: "Modifier le tableau de bord",
    visible_items: "Pages affichées dans la barre",
    tab: "onglet",
    show_edit: "Bouton « Modifier le tableau de bord »",
    show_badge: "Pastille des mises à jour sur Paramètres",
    reserve_space: "Décaler le tableau de bord (pas de chevauchement)",
    show_views: "Onglets de ce tableau de bord",
    show_panels: "Pages de la barre latérale de HA",
    hide_sidebar: "Masquer la barre latérale de HA",
    hide_header: "Masquer le bandeau d'onglets de HA",
    position: "Côté de l'écran",
    left: "Gauche",
    right: "Droite",
    mobile_bottom: "Barre en bas de l'écran sur téléphone",
  },
  en: {
    color: "Accent color",
    blur: "Background blur",
    opacity: "Glass opacity",
    title: "Menu title",
    nav_placeholder: "Glass navigation bar: it shows on the edge of the screen (this box is only visible in edit mode).",
    nav_icon: "Menu icon",
    edit: "Edit dashboard",
    visible_items: "Pages shown in the bar",
    tab: "view",
    show_edit: "\"Edit dashboard\" button",
    show_badge: "Update badge on Settings",
    reserve_space: "Shift the dashboard (no overlap)",
    show_views: "This dashboard's views",
    show_panels: "Home Assistant sidebar pages",
    hide_sidebar: "Hide the Home Assistant sidebar",
    hide_header: "Hide the Home Assistant view tabs",
    position: "Screen side",
    left: "Left",
    right: "Right",
    mobile_bottom: "Bottom bar on phones",
  },
};

const tr = (hass, key) => {
  const lang = (hass?.language || navigator.language || "en").slice(0, 2);
  return (STRINGS[lang] || STRINGS.en)[key] || STRINGS.en[key] || key;
};

const bool = (name) => ({ name, selector: { boolean: {} } });
const pairOf = (...items) => ({ type: "grid", name: "", schema: items });

const GLASS_CARD_CSS = `
  :host {
    display: block;
    height: 100%;
    --gc-backdrop: blur(15px) saturate(1.3);
    --gc-opacity: 0.1;
  }
  ha-card {
    position: relative;
    height: 100%;
    box-sizing: border-box;
    overflow: hidden;
    isolation: isolate;
    color: #fff;
    background: rgba(255, 255, 255, var(--gc-opacity)) !important;
    backdrop-filter: var(--gc-backdrop);
    -webkit-backdrop-filter: var(--gc-backdrop);
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: 24px;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.15);
  }
  [hidden] {
    display: none !important;
  }
`;

const applyGlass = (el, cfg) => {
  const blur = Number(cfg.blur ?? 15);
  el.style.setProperty("--gc-backdrop", blur > 0 ? `blur(${blur}px) saturate(1.3)` : "none");
  el.style.setProperty("--gc-opacity", String(Number(cfg.opacity ?? 10) / 100));
};

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const fireEvent = (node, type, detail) =>
  node.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));


/* ---------- Barre de navigation flottante ---------- */

// Icônes des pages intégrées de HA (le panneau ne fournit pas toujours la sienne).
const PANEL_ICONS = {
  lovelace: "mdi:view-dashboard",
  map: "mdi:map",
  energy: "mdi:lightning-bolt",
  logbook: "mdi:format-list-bulleted-type",
  history: "mdi:chart-box",
  "media-browser": "mdi:play-box-multiple",
  todo: "mdi:clipboard-list",
  calendar: "mdi:calendar",
  config: "mdi:cog",
  "developer-tools": "mdi:hammer",
};
const PANEL_SKIP = ["profile", "notifications", "developer-tools"];

// Styles injectés dans HA pour masquer sa barre latérale et son bandeau d'onglets
// (mêmes sélecteurs que kiosk-mode ; retirés dès qu'on quitte le tableau de bord).
const HIDE_SIDEBAR_MAIN_CSS = `
  :host { --ha-sidebar-width: 0px !important; --mdc-drawer-width: 0px !important; }
  partial-panel-resolver { --mdc-top-app-bar-width: 100% !important; }
  ha-drawer > ha-sidebar { display: none !important; }
`;
const HIDE_SIDEBAR_DRAWER_CSS = `
  wa-drawer, .sidebar-shell, aside.mdc-drawer { display: none !important; }
  .app-content, .mdc-drawer-app-content { padding-inline-start: 0 !important; margin-inline-start: 0 !important; width: 100% !important; }
`;
// Place réservée à la barre : le contenu du tableau de bord est décalé au lieu d'être recouvert.
// PC / tablette : marge du côté de la barre (16 px + 56 px + 16 px). Téléphone : marge en bas, ou sur le côté.
const reserveCss = (side, mobileBottom) => {
  const edge = side === "right" ? "end" : "start";
  return `
  #view { box-sizing: border-box; }
  @media (min-width: 601px) {
    #view { padding-inline-${edge}: 88px !important; }
  }
  @media (max-width: 600px) {
    #view { ${mobileBottom ? "padding-bottom: calc(76px + env(safe-area-inset-bottom, 0px)) !important;" : `padding-inline-${edge}: 80px !important;`} }
  }
`;
};

const HIDE_HEADER_CSS = `
  .header { display: none !important; }
  #view {
    min-height: 100vh !important;
    padding-top: calc(env(safe-area-inset-top, 0px) + var(--view-container-padding-top, 0px)) !important;
  }
`;

const NAV_STYLE = `
  :host {
    --nav-accent: 212, 232, 138;
    --gc-backdrop: blur(20px) saturate(1.3);
    --gc-opacity: 0.12;
    position: fixed;
    z-index: 5;
    top: 50%;
    left: calc(16px + env(safe-area-inset-left, 0px));
    transform: translateY(-50%);
    font-family: var(--ha-font-family-body, var(--paper-font-body1_-_font-family, Roboto, sans-serif));
    color: #fff;
  }
  :host([side="right"]) { left: auto; right: calc(16px + env(safe-area-inset-right, 0px)); }
  nav {
    display: flex;
    flex-direction: column;
    gap: 4px;
    width: 56px;
    max-height: calc(100vh - 32px);
    overflow: hidden auto;
    scrollbar-width: none;
    padding: 10px 8px;
    box-sizing: border-box;
    border-radius: 28px;
    position: relative;
    transition: width 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
  }
  /* Le verre est une couche à part, sous la liste : un flou posé directement sur un bloc
     qui défile laisse des bandes plus claires dans Chrome au survol des lignes. */
  .glass {
    position: absolute;
    inset: 0;
    border-radius: 28px;
    background: rgba(255, 255, 255, var(--gc-opacity));
    backdrop-filter: var(--gc-backdrop);
    -webkit-backdrop-filter: var(--gc-backdrop);
    border: 1px solid rgba(255, 255, 255, 0.2);
    box-sizing: border-box;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.25);
    pointer-events: none;
  }
  nav::-webkit-scrollbar { display: none; }
  :host([open]) nav { width: 220px; }
  @media (hover: hover) {
    nav:hover { width: 220px; }
  }
  .it {
    display: flex;
    align-items: center;
    gap: 14px;
    height: 40px;
    flex: none;
    padding: 0 8px;
    border-radius: 20px;
    color: rgba(255, 255, 255, 0.85);
    text-decoration: none;
    white-space: nowrap;
    cursor: pointer;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
    transition: background 0.25s, color 0.25s;
  }
  .it { position: relative; }
  .it ha-icon { --mdc-icon-size: 22px; flex: none; }
  /* Pastille (mises à jour / réparations) : coin de l'icône, puis en bout de ligne quand la barre est ouverte. */
  .badge {
    position: absolute;
    left: 21px;
    top: 21px;
    min-width: 16px;
    height: 16px;
    padding: 0 4px;
    box-sizing: border-box;
    border-radius: 8px;
    background: rgb(var(--nav-accent));
    color: #1c1f14;
    font-size: 10px;
    font-weight: 700;
    line-height: 16px;
    text-align: center;
    box-shadow: 0 0 8px rgba(var(--nav-accent), 0.6);
    pointer-events: none;
  }
  .it.active .badge { background: #1c1f14; color: rgb(var(--nav-accent)); box-shadow: none; }
  :host([open]) .badge { position: static; margin-left: auto; min-width: 20px; height: 20px; border-radius: 10px; font-size: 11px; line-height: 20px; }
  @media (hover: hover) {
    nav:hover .badge { position: static; margin-left: auto; min-width: 20px; height: 20px; border-radius: 10px; font-size: 11px; line-height: 20px; }
  }
  .it span { font-size: 14px; font-weight: 500; opacity: 0; transition: opacity 0.2s; }
  :host([open]) .it span { opacity: 1; }
  @media (hover: hover) {
    nav:hover .it span { opacity: 1; }
    .it:hover { background: rgba(255, 255, 255, 0.12); }
  }
  .it.active {
    background: rgb(var(--nav-accent));
    color: #1c1f14;
    box-shadow: 0 0 18px rgba(var(--nav-accent), 0.45);
  }
  .it.head { color: #fff; flex: 1; min-width: 0; }
  .headrow { display: flex; align-items: center; gap: 4px; flex: none; }
  .pen {
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    color: #fff;
    background: rgba(255, 255, 255, 0.12);
    cursor: pointer;
    opacity: 0;
    pointer-events: none;
    -webkit-tap-highlight-color: transparent;
    transition: opacity 0.2s, background 0.25s;
  }
  .pen ha-icon { --mdc-icon-size: 18px; }
  :host([open]) .pen { opacity: 1; pointer-events: auto; }
  @media (hover: hover) {
    nav:hover .pen { opacity: 1; pointer-events: auto; }
    .pen:hover { background: rgba(255, 255, 255, 0.25); }
  }
  .it.head span { font-size: 16px; font-weight: 700; }
  .sep { height: 1px; flex: none; margin: 4px 6px; background: rgba(255, 255, 255, 0.18); }

  /* Téléphone : barre horizontale en bas de l'écran. */
  @media (max-width: 600px) {
    :host([mobile="bottom"]) {
      top: auto;
      left: 50%;
      right: auto;
      bottom: calc(12px + env(safe-area-inset-bottom, 0px));
      transform: translateX(-50%);
      max-width: calc(100vw - 24px);
    }
    :host([mobile="bottom"]) nav,
    :host([mobile="bottom"][open]) nav {
      flex-direction: row;
      width: auto;
      max-width: 100%;
      max-height: none;
      overflow: auto hidden;
      padding: 8px;
    }
    :host([mobile="bottom"]) .it { width: 40px; padding: 0; justify-content: center; }
    :host([mobile="bottom"]) .it span,
    :host([mobile="bottom"]) .it.head,
    :host([mobile="bottom"]) .sep { display: none; }
    :host([mobile="bottom"]) .badge,
    :host([mobile="bottom"]) nav:hover .badge { position: absolute; left: 22px; top: 20px; margin: 0; min-width: 16px; height: 16px; font-size: 10px; line-height: 16px; }
    :host([mobile="bottom"]) .pen { opacity: 1; pointer-events: auto; width: 40px; height: 40px; }
  }
`;

// Liens proposés automatiquement : vues du tableau de bord, puis pages de la barre latérale de HA.
const availableItems = (cfg, hass, lovelace, base) => {
  const groups = [];
  if (cfg.show_views !== false) {
    const views = lovelace?.config?.views || [];
    groups.push(
      views
        .filter((v) => v.visible !== false && !v.subview)
        .map((v, i) => ({
          name: v.title || v.path || String(i + 1),
          icon: v.icon || "mdi:view-dashboard-variant",
          path: `/${base}/${v.path ?? i}`,
          view: true,
        }))
    );
  }
  if (cfg.show_panels !== false && hass?.panels) {
    groups.push(
      Object.values(hass.panels)
        .filter((p) => (p.title || p.component_name === "lovelace") && !PANEL_SKIP.includes(p.url_path))
        .filter((p) => !(p.component_name === "config" && !hass.user?.is_admin))
        .map((p) => ({
          name: (p.title && hass.localize?.(`panel.${p.title}`)) || p.title || hass.localize?.("panel.states") || p.url_path,
          icon: p.icon || PANEL_ICONS[p.component_name] || PANEL_ICONS[p.url_path] || "mdi:apps",
          path: `/${p.url_path}`,
        }))
        .sort((a, b) => (a.path === "/config") - (b.path === "/config"))
    );
  }
  return groups.filter((g) => g.length);
};

const navigateTo = (path) => {
  if (/^https?:\/\//.test(path)) {
    window.open(path, "_blank", "noopener");
    return;
  }
  history.pushState(null, "", path);
  window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
};

// Même calcul que la barre latérale de HA : mises à jour installables + réparations non ignorées.
const countUpdates = (hass) => {
  let n = 0;
  for (const id in hass?.states || {}) {
    if (!id.startsWith("update.")) continue;
    const st = hass.states[id];
    if (st.state === "on" && (st.attributes?.supported_features ?? 1) & 1) n++;
  }
  return n;
};

// Barre unique, posée sur <body> pour échapper aux grilles et transformations du tableau de bord.
// Elle reste en place quand on change de vue, et disparaît quand on quitte le tableau de bord.
const GlassNav = {
  host: null,
  owner: null,
  base: null,
  hidden: [],
  bypass: false,

  attach(card) {
    if (!this.host) {
      this.host = document.createElement("div");
      this.host.className = "glass-nav";
      const root = this.host.attachShadow({ mode: "open" });
      root.innerHTML = `<style>${NAV_STYLE}</style><div class="glass"></div><nav></nav>`;
      this.nav = root.querySelector("nav");
      this._html = null;
      this._bind();
      document.body.append(this.host);
      window.addEventListener("location-changed", this._onLocation);
      window.addEventListener("popstate", this._onLocation);
    }
    this.owner = card;
    this.base = location.pathname.split("/")[1];
    this.render();
    this.applyHide();
  },

  // Une carte retirée de la page : on garde la barre tant qu'on reste sur le même tableau de bord.
  detach(card) {
    if (this.owner !== card) return;
    setTimeout(() => {
      if (this.owner === card && !card.isConnected && location.pathname.split("/")[1] !== this.base) {
        this.destroy();
      }
    }, 0);
  },

  destroy() {
    this.restore();
    this.host?.remove();
    window.removeEventListener("location-changed", this._onLocation);
    window.removeEventListener("popstate", this._onLocation);
    this.host = this.owner = this.base = this._html = null;
  },

  _onLocation: () => {
    const g = GlassNav;
    setTimeout(() => {
      if (!g.host) return;
      if (location.pathname.split("/")[1] !== g.base && !g.owner?.isConnected) {
        g.destroy();
        return;
      }
      g.render();
      g.applyHide();
    }, 0);
  },

  _bind() {
    let timer = null;
    let long = false;
    this.nav.addEventListener("pointerdown", (ev) => {
      if (!ev.target.closest(".head")) return;
      long = false;
      timer = setTimeout(() => {
        // Appui long sur l'en-tête : réafficher les barres de HA (pour modifier le tableau de bord).
        long = true;
        this.bypass = !this.bypass;
        this.applyHide();
      }, 700);
    });
    const cancel = () => clearTimeout(timer);
    this.nav.addEventListener("pointerup", cancel);
    this.nav.addEventListener("pointerleave", cancel);
    this.nav.addEventListener("click", (ev) => {
      const it = ev.target.closest(".it, .pen");
      if (!it) return;
      ev.preventDefault();
      if (it.classList.contains("edit")) {
        this.host.removeAttribute("open");
        this.startEdit();
        return;
      }
      if (it.classList.contains("head")) {
        if (!long) this.host.toggleAttribute("open");
        return;
      }
      this.host.removeAttribute("open");
      navigateTo(it.dataset.path);
    });
  },

  items() {
    const card = this.owner;
    const cfg = card?._config || {};
    if (Array.isArray(cfg.items) && cfg.items.length) return [cfg.items];
    const hide = new Set(cfg.hide_items || []);
    return availableItems(cfg, card?._hass, card?._dashboard(), this.base)
      .map((g) => g.filter((it) => !hide.has(it.path)))
      .filter((g) => g.length);
  },

  // Réparations : lues une fois puis suivies en direct (administrateurs seulement).
  _watchRepairs(hass) {
    if (this._repairsConn === hass?.connection || !hass?.connection || !hass.user?.is_admin) return;
    this._repairsConn = hass.connection;
    const load = () =>
      hass.connection
        .sendMessagePromise({ type: "repairs/list_issues" })
        .then((r) => {
          this.repairs = (r?.issues || []).filter((i) => !i.ignored).length;
          this.render();
        })
        .catch(() => {});
    load();
    hass.connection.subscribeEvents?.(load, "repairs_issue_registry_updated")?.catch?.(() => {});
  },

  badgeCount() {
    const cfg = this.owner?._config || {};
    if (cfg.show_badge === false) return 0;
    return countUpdates(this.owner._hass) + (this.repairs || 0);
  },

  render() {
    if (!this.host || !this.owner) return;
    const cfg = this.owner._config;
    this._watchRepairs(this.owner._hass);
    const badge = this.badgeCount();
    this.host.setAttribute("side", cfg.position === "right" ? "right" : "left");
    this.host.setAttribute("mobile", cfg.mobile_bottom === false ? "side" : "bottom");
    applyGlass(this.host, { blur: 20, opacity: 12, ...cfg });
    const c = Array.isArray(cfg.color) ? cfg.color : [212, 232, 138];
    this.host.style.setProperty("--nav-accent", c.join(", "));

    const groups = this.items();
    const here = decodeURI(location.pathname);
    // Lien actif : celui dont le chemin correspond le mieux à la page affichée.
    let best = null;
    for (const it of groups.flat()) {
      const p = String(it.path || "").replace(/\/$/, "");
      if (p && (here === p || here.startsWith(`${p}/`)) && (!best || p.length > best.length)) best = p;
    }
    const views = this.owner._dashboard()?.config?.views || [];
    // Racine du tableau de bord (« /dashboard-maison ») = première vue.
    if (!best && here.split("/").length === 2 && views.length) best = `/${this.base}/${views[0].path ?? 0}`;

    const link = (it) => {
      const p = String(it.path || "").replace(/\/$/, "");
      return `<a class="it ${p === best ? "active" : ""}" href="${esc(it.path)}" data-path="${esc(it.path)}">
        <ha-icon icon="${esc(it.icon || "mdi:circle-medium")}"></ha-icon><span>${esc(it.name)}</span>${
        p === "/config" && badge ? `<b class="badge">${badge > 99 ? "99+" : badge}</b>` : ""
      }</a>`;
    };
    const lovelace = this.owner._dashboard();
    const canEdit = cfg.show_edit !== false && this.owner._hass?.user?.is_admin !== false;
    const pen = canEdit
      ? `<a class="pen edit" title="${esc(tr(this.owner._hass, "edit"))}"><ha-icon icon="mdi:pencil"></ha-icon></a>`
      : "";
    const head = `<div class="headrow"><a class="it head">
      <ha-icon icon="${esc(cfg.icon || "mdi:menu")}"></ha-icon><span>${esc(cfg.title || "Menu")}</span></a>${pen}</div>`;
    const html = head + groups.map((g) => `<div class="sep"></div>${g.map(link).join("")}`).join("");
    if (html !== this._html) this.nav.innerHTML = this._html = html;
  },

  // Masque la barre latérale et les onglets de HA (sauf en mode édition ou après un appui long).
  applyHide() {
    const cfg = this.owner?._config || {};
    const editing = new URLSearchParams(location.search).has("edit") || !!this.owner?._dashboard()?.editMode;
    const off = this.bypass || editing;
    this.restore();
    this._dodgeSidebar(off);
    const add = (root, css) => {
      if (!root) return;
      const st = document.createElement("style");
      st.dataset.glassNav = "";
      st.textContent = css;
      root.append(st);
      this.hidden.push(st);
    };
    // La place pour la barre est gardée aussi en mode édition (la barre reste affichée).
    if (cfg.reserve_space !== false) {
      add(this.owner?._huiRoot()?.shadowRoot, reserveCss(cfg.position, cfg.mobile_bottom !== false));
    }
    if (off) return;
    if (cfg.hide_sidebar !== false) {
      const main = document.querySelector("home-assistant")?.shadowRoot?.querySelector("home-assistant-main")?.shadowRoot;
      add(main, HIDE_SIDEBAR_MAIN_CSS);
      add(main?.querySelector("ha-drawer")?.shadowRoot, HIDE_SIDEBAR_DRAWER_CSS);
    }
    if (cfg.hide_header !== false) add(this.owner?._huiRoot()?.shadowRoot, HIDE_HEADER_CSS);
  },

  // Bouton crayon : barres HA réaffichées + mode édition ; on remasque à la sortie du mode édition.
  startEdit() {
    const lovelace = this.owner?._dashboard();
    this.bypass = true;
    this.applyHide();
    // Sans accès au mode édition, on se contente de réafficher les barres de HA (crayon d'origine).
    if (typeof lovelace?.setEditMode !== "function") return;
    lovelace.setEditMode(true);
    clearInterval(this._editTimer);
    this._editTimer = setInterval(() => {
      if (!this.host) return clearInterval(this._editTimer);
      if (!this.owner?._dashboard()?.editMode) {
        clearInterval(this._editTimer);
        this.bypass = false;
        this.applyHide();
      }
    }, 1000);
  },

  // Barres de HA visibles : on décale la pilule à droite de la barre latérale au lieu de la recouvrir.
  _dodgeSidebar(visible) {
    if (!this.host) return;
    this.host.style.removeProperty("left");
    this.host.style.removeProperty("right");
    if (!visible || window.matchMedia?.("(max-width: 600px)").matches) return;
    const main = document.querySelector("home-assistant")?.shadowRoot?.querySelector("home-assistant-main")?.shadowRoot;
    const drawer = main?.querySelector("ha-drawer");
    const side = drawer?.shadowRoot?.querySelector(".sidebar-shell") || main?.querySelector("ha-sidebar");
    const r = side?.getBoundingClientRect();
    if (!r || !r.width || r.right > window.innerWidth / 2) return;
    if (this.host.getAttribute("side") !== "right") this.host.style.left = `${Math.round(r.right) + 16}px`;
  },

  restore() {
    this.hidden.forEach((st) => st.remove());
    this.hidden = [];
  },
};

class GlassNavCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; }
        :host(:not([edit])) { display: none; }
        ${GLASS_CARD_CSS}
        ha-card { height: auto; padding: 12px 16px; display: flex; align-items: center; gap: 12px; font-size: 14px; }
      </style>
      <ha-card><ha-icon icon="mdi:dock-left"></ha-icon><span></span></ha-card>
    `;
  }

  static getConfigElement() {
    return document.createElement("glass-nav-card-editor");
  }

  static getStubConfig() {
    return { title: "Maison", icon: "mdi:home-assistant" };
  }

  setConfig(config) {
    this._config = { hide_sidebar: true, hide_header: true, show_views: true, show_panels: true, ...config };
    this._update();
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    this._syncEdit();
    if (first || hass.panels !== this._panels) {
      this._panels = hass.panels;
      this._update();
    } else if (GlassNav.owner === this) {
      // render() ne réécrit la barre que si le contenu a changé (nouvelle mise à jour, etc.).
      GlassNav.render();
    }
  }

  // Dans l'éditeur ou en mode édition, la carte s'affiche pour pouvoir être modifiée.
  set preview(v) {
    this._preview = v;
    this._update();
  }

  getCardSize() {
    return 1;
  }

  getGridOptions() {
    return { columns: 12, rows: "auto" };
  }

  connectedCallback() {
    this._update();
  }

  disconnectedCallback() {
    GlassNav.detach(this);
  }

  // Mémorisé : la barre continue de s'en servir quand on change de vue (carte retirée de la page).
  _huiRoot() {
    let node = this;
    while (node) {
      node = node.getRootNode()?.host;
      if (node?.localName === "hui-root") return (this._root = node);
    }
    return this._root || null;
  }

  _dashboard() {
    return this._huiRoot()?.lovelace;
  }

  _syncEdit() {
    const editing = this._preview || new URLSearchParams(location.search).has("edit") || this._dashboard()?.editMode;
    this.toggleAttribute("edit", !!editing);
  }

  _update() {
    if (!this._config) return;
    this._syncEdit();
    this.shadowRoot.querySelector("span").textContent = tr(this._hass, "nav_placeholder");
    // Seule la carte posée dans le tableau de bord pilote la barre (pas l'aperçu de l'éditeur).
    if (this.isConnected && this._hass && !this._preview && this._huiRoot()) GlassNav.attach(this);
    else if (GlassNav.owner === this) GlassNav.render();
  }
}


/* ---------- Éditeur visuel ---------- */

class GlassBaseEditor extends HTMLElement {
  get _schema() {
    return [];
  }
  get _defaults() {
    return {};
  }
  // Conversion config → données du formulaire, et inversement.
  _toForm(config) {
    return config;
  }
  _fromForm(value) {
    return value;
  }

  setConfig(config) {
    this._config = config;
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  connectedCallback() {
    this._ensureHaForm().then(() => this._render());
  }

  // ha-form n'est chargé par HA qu'à l'ouverture d'un éditeur natif : on force son chargement.
  async _ensureHaForm() {
    if (customElements.get("ha-form")) return;
    try {
      const helpers = await window.loadCardHelpers?.();
      const card = await helpers?.createCardElement({ type: "entities", entities: [] });
      await card?.constructor?.getConfigElement?.();
    } catch (e) {
      /* ignoré */
    }
  }

  _render() {
    if (!this._hass || !this._config || !customElements.get("ha-form")) return;
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.addEventListener("value-changed", (ev) => {
        ev.stopPropagation();
        const config = this._fromForm({ ...ev.detail.value });
        for (const k of Object.keys(config)) {
          if (config[k] === "" || config[k] === null || config[k] === undefined) delete config[k];
        }
        // Couleur par défaut affichée dans le formulaire : on ne l'écrit pas dans la config
        // (sinon elle écraserait la couleur réelle des lumières).
        if (Array.isArray(config.color) && config.color.join() === DEFAULT_ACCENT.join()) {
          delete config.color;
        }
        this._config = config;
        this.dispatchEvent(
          new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true })
        );
      });
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._form.data = { ...this._defaults, ...this._toForm(this._config) };
    this._form.schema = this._schema;
    this._form.computeLabel = (s) => s.title || tr(this._hass, s.name);
  }
}


const NAV_SCHEMA = [
  pairOf({ name: "title", selector: { text: {} } }, { name: "nav_icon", selector: { icon: {} } }),
  pairOf(bool("show_views"), bool("show_panels")),
  { name: "visible_items", selector: { select: { multiple: true, mode: "list", options: [] } } },
  pairOf(bool("hide_sidebar"), bool("hide_header")),
  pairOf(bool("show_edit"), bool("show_badge")),
  pairOf({ name: "position", selector: { select: { mode: "dropdown", options: ["left", "right"] } } }, bool("mobile_bottom"), bool("reserve_space")),
  { name: "color", selector: { color_rgb: {} } },
  pairOf(
    { name: "blur", selector: { number: { min: 0, max: 40, step: 1, mode: "slider", unit_of_measurement: "px" } } },
    { name: "opacity", selector: { number: { min: 0, max: 50, step: 1, mode: "slider", unit_of_measurement: "%" } } }
  ),
];

class GlassNavCardEditor extends GlassBaseEditor {
  get _schema() {
    // Libellés traduits pour la liste « Côté de l'écran ».
    const sch = JSON.parse(JSON.stringify(NAV_SCHEMA));
    sch[5].schema[0].selector.select.options = ["left", "right"].map((v) => ({ value: v, label: tr(this._hass, v) }));
    const all = this._allItems();
    if (Array.isArray(this._config?.items) && this._config.items.length) sch.splice(2, 1);
    else sch[2].selector.select.options = all.map((it) => ({
      value: it.path,
      label: `${it.name} · ${it.view ? tr(this._hass, "tab") : it.path}`,
    }));
    return sch;
  }
  _allItems() {
    const owner = GlassNav.owner;
    const base = GlassNav.base || location.pathname.split("/")[1];
    return availableItems(this._config || {}, this._hass, owner?._dashboard(), base).flat();
  }
  get _defaults() {
    return { show_views: true, show_panels: true, hide_sidebar: true, hide_header: true, show_edit: true, show_badge: true, reserve_space: true, position: "left", mobile_bottom: true, color: [212, 232, 138], blur: 20, opacity: 12 };
  }
  _toForm(config) {
    const { icon, hide_items, ...rest } = config;
    const hide = new Set(hide_items || []);
    return { ...rest, nav_icon: icon, visible_items: this._allItems().map((it) => it.path).filter((p) => !hide.has(p)) };
  }
  _fromForm(value) {
    const { nav_icon, visible_items, ...rest } = value;
    const out = { ...rest, icon: nav_icon };
    if (visible_items) {
      const shown = new Set(visible_items);
      // On garde les pages masquées qui ne sont pas proposées en ce moment (autre tableau de bord…).
      const offered = new Set(this._allItems().map((it) => it.path));
      const hide = [
        ...(this._config.hide_items || []).filter((p) => !offered.has(p)),
        ...[...offered].filter((p) => !shown.has(p)),
      ];
      if (hide.length) out.hide_items = hide;
      else delete out.hide_items;
    } else if (this._config.hide_items) {
      out.hide_items = this._config.hide_items;
    }
    if (Array.isArray(out.color) && out.color.join() === "212,232,138") delete out.color;
    return out;
  }
}

/* ---------- Enregistrement ---------- */

if (!customElements.get("glass-nav-card")) customElements.define("glass-nav-card", GlassNavCard);
if (!customElements.get("glass-nav-card-editor")) customElements.define("glass-nav-card-editor", GlassNavCardEditor);

window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === "glass-nav-card")) {
  window.customCards.push({
    type: "glass-nav-card",
    name: "Glass Nav Card",
    description: "Barre de navigation flottante en verre, qui se déplie au survol et remplace la barre latérale de HA.",
    preview: false,
    documentationURL: "https://github.com/mrcouscous49-ui/glass-nav-card",
  });
}

console.info(
  `%c GLASS-NAV %c v${VERSION} `,
  "color: #1c1f14; background: #d4e88a; font-weight: 700; border-radius: 4px 0 0 4px; padding: 2px 4px;",
  "color: #d4e88a; background: #1c1c1e; border-radius: 0 4px 4px 0; padding: 2px 4px;"
);
