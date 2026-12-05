// ==UserScript==
// @name         Playbox Odoo - 购物车数字键盘
// @name:zh       手机专用｜数字键盘
// @name:zh-CN    手机专用｜数字键盘
// @name:zh-Hans  手机专用｜数字键盘
// @name:es       手机专用｜数字键盘
// @name:es-MX    手机专用｜数字键盘
// @name:en       手机专用｜数字键盘
// @namespace    https://playboxelectronics1.odoo.com/playbox-suite
// @version      1.0.0.3
// @tag          手机专用
// @description  手机专用。用购物车下方的键盘按钮展开或收起大按键数字键盘。
// @author       Playbox
// @run-at       document-start
// @match        https://*/pos/ui*
// @noframes
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        unsafeWindow
// @updateURL    https://raw.githubusercontent.com/Leslia98/Playbox-POS-Tools/mobile-edge/mobile/playbox-cart-keypad.user.js
// @downloadURL  https://raw.githubusercontent.com/Leslia98/Playbox-POS-Tools/mobile-edge/mobile/playbox-cart-keypad.user.js
// ==/UserScript==

(function () {
    "use strict";
    if (window.top !== window.self || !/^\/pos\/ui(?:\/|$)/.test(location.pathname)) return;
    const page = typeof unsafeWindow === "undefined" ? window : unsafeWindow;
    const pricingControls = [
        ".product-screen .numpad-price", ".product-screen .numpad-discount",
        "body.pos button.js_discount",
        ".control-buttons button:has(> i.fa-star)", ".control-buttons button:has(> i.fa-barcode)",
        ".control-buttons-modal button:has(> i.fa-star)", ".control-buttons-modal button:has(> i.fa-barcode)"
    ].join(",");
    function quantityMode() {
        const pos = page.posmodel || page.__pbBoxBarcodeNativeBridgeV1?.posStore;
        if (pos && (pos.numpadMode === "discount" || pos.numpadMode === "price")) {
            pos.numberBuffer?.reset();
            pos.numpadMode = "quantity";
        }
    }
    window.addEventListener("click", event => {
        if (event.target.closest?.(pricingControls)) {
            event.preventDefault();
            event.stopImmediatePropagation();
        }
        if (event.target.closest?.(".product-screen")) quantityMode();
    }, true);
    window.addEventListener("keydown", event => {
        if (/^[0-9.,-]$|^Backspace$/.test(event.key) && document.querySelector(".product-screen")) quantityMode();
    }, true);
    const awaitingPad = `
        ${pricingControls} {display:none!important}
        body.pos .product-screen:is(:not([data-pb-pad-layout]),[data-pb-pad-layout="pending"])
        .leftpane .subpads > .numpad:has(>button.numpad-qty) {visibility:hidden!important;position:absolute!important}
    `;
    const initialPadStyle = document.createElement("style");
    initialPadStyle.textContent = awaitingPad;
    (document.head || document.documentElement)?.append(initialPadStyle);
    // Release the native keys if initialization fails.
    setTimeout(() => initialPadStyle.remove(), 4000);

    const assets = 'script[src*="/web/assets/"][src*="point_of_sale.assets"]';
    let attempts = 0;
    function startWhenOdooReady() {
        const app = window.odoo;
        const bodyMatches = document.body?.classList.contains("pos");
        const runtimeMatches = typeof app?.define === "function" && Number(app.pos_config_id) > 0;
        const asset = document.querySelector(assets);
        if (bodyMatches && (runtimeMatches || asset)) {
            if (document.documentElement.hasAttribute("data-pb-cart-keypad")) return;
            document.documentElement.setAttribute("data-pb-cart-keypad","1.0.0.3");
            setupCartKeypad();
        } else if (++attempts < 120 && (document.readyState !== "complete" || bodyMatches || asset || app)) {
            setTimeout(startWhenOdooReady, 500);
        }
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", startWhenOdooReady, {once:true});
    else startWhenOdooReady();

    function setupCartKeypad() {
        const scope = ".product-screen[data-pb-pad-layout]";
        const mobile = scope + '[data-pb-pad-layout="compact"] .leftpane .subpads > .numpad';
        const side = scope + '[data-pb-pad-layout="side"]';
        const dock = side + ' .leftpane .subpads > .numpad';
        const css = document.createElement("style");
        // Odoo's getNumpadButtons() order; the original buttons keep their handlers and permissions.
        const keyAreas = ["n1","n2","n3","qty","n4","n5","n6","discount","n7","n8","n9","price","sign","n0","decimal","back"];
        css.textContent = `
            ${awaitingPad}
            ${mobile} {
                grid-template-columns:repeat(6,minmax(0,1fr))!important;
                grid-template-areas:"n1 n2 n3 n4 n5 back" "n6 n7 n8 n9 n0 decimal" "qty qty qty qty sign sign";
                gap:3px;
            }
            ${mobile} > button {min-width:0;min-height:46px!important;padding:2px!important;font-size:clamp(18px,5vw,22px)!important;line-height:1.2!important}
            ${mobile} > :is(.numpad-qty,.numpad-price) {font-size:16px!important}
            ${keyAreas.map((area,index)=>mobile+" > :nth-child("+(index+1)+"){grid-area:"+area+"}").join("\n")}
            @media (orientation:landscape) and (min-width:560px) {
                ${mobile} {
                    grid-template-columns:repeat(7,minmax(0,1fr))!important;
                    grid-template-areas:"n1 n2 n3 n4 n5 qty back" "n6 n7 n8 n9 n0 sign decimal";
                }
            }
            .pb-cart-pad-head {display:none}
            ${dock},${side} .pb-cart-pad-head {position:fixed!important;left:var(--pb-pad-left);width:var(--pb-pad-width)!important;box-sizing:border-box;z-index:8;background:var(--bs-body-bg,white);border:1px solid #c9c4ca;box-shadow:0 2px 8px #24202b24}
            ${dock} {display:grid!important;bottom:var(--pb-pad-bottom);height:var(--pb-pad-height)!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;grid-template-rows:repeat(4,minmax(0,1fr))!important;gap:3px;margin:0!important;padding:0 6px 6px;border-top:0;border-radius:0 0 9px 9px}
            ${dock} > button {min-width:0;min-height:0;height:auto;font-size:15px!important;font-weight:600;line-height:1.2!important;padding:2px!important;border-radius:4px!important}
            ${dock} > button.active {outline:2px solid #6b4964;outline-offset:-2px}
            ${side} .pb-cart-pad-head {display:flex;align-items:center;justify-content:space-between;gap:6px;padding:3px 7px;height:33px;bottom:calc(var(--pb-pad-bottom) + var(--pb-pad-height));border-bottom:0;border-radius:9px 9px 0 0;box-shadow:none;font-size:13px}
            .pb-cart-pad-head span {white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600}
            .pb-cart-pad-head button {height:26px;width:28px;padding:0;line-height:1;font-size:19px;flex:none;border-radius:5px}
            .pb-numpad-hidden ${scope}:not([data-pb-keypad-hidden]) .leftpane .subpads > .numpad,
            .pb-numpad-hidden ${side}:not([data-pb-keypad-hidden]) .pb-cart-pad-head {display:none!important}
            ${scope}[data-pb-keypad-hidden="true"] .leftpane .subpads > .numpad,
            ${scope}[data-pb-keypad-hidden="true"] .pb-cart-pad-head {display:none!important}
            ${scope}[data-pb-keypad-hidden="false"] .leftpane .subpads > .numpad {display:grid!important}
            #pb-cart-keypad-toggle {display:inline-flex;align-items:center;justify-content:center;gap:4px;align-self:stretch;white-space:nowrap;font-weight:600}
            @media (max-width:640px) {
                #pb-cart-keypad-toggle {min-width:36px;padding:0 6px;line-height:1}
                #pb-cart-keypad-toggle .pb-keypad-label {display:none}
            }
        `;
        document.head.append(css);
        initialPadStyle.remove();
        let screen, right, scheduled = false;
        const head = document.createElement("div");
        head.className = "pb-cart-pad-head";
        const title = document.createElement("span"), close = document.createElement("button");
        close.type = "button";
        close.className = "btn btn-light";
        head.append(title,close);
        const storageKey = "hidden:" + location.origin;
        let savedHidden = GM_getValue(storageKey, null);
        const button = document.createElement("button");
        button.type = "button";
        button.id = "pb-cart-keypad-toggle";
        button.className = "btn btn-secondary";
        const icon = document.createElement("i");
        icon.className = "fa fa-keyboard-o";
        icon.setAttribute("aria-hidden","true");
        const buttonLabel = document.createElement("span");
        buttonLabel.className = "pb-keypad-label";
        button.append(icon,buttonLabel);
        const receiptButton = () => screen?.querySelector(".leftpane .control-buttons #pb-toggle-numpad-btn");
        function toggle() {
            const existing = receiptButton();
            if (existing) existing.click();
            else {
                savedHidden = screen.dataset.pbKeypadHidden !== "true";
                GM_setValue(storageKey,savedHidden);
            }
            schedule();
        }
        button.addEventListener("click",toggle);
        close.addEventListener("click",()=>{
            toggle();
            (button.isConnected ? button : receiptButton())?.focus({preventScroll:true});
        });
        document.addEventListener("keydown", event=>{
            if (event.ctrlKey && event.key === "`" && screen?.getClientRects().length &&
                button.isConnected && !receiptButton() && !document.querySelector(".modal.show,dialog[open]")) {
                event.preventDefault();
                event.stopImmediatePropagation();
                toggle();
            }
        },true);
        function isSpanish() {
            try {
                const pref = JSON.parse(localStorage.getItem("pb-suite:language:v1"));
                if (pref?.schema === 1 && pref.language) return pref.language.startsWith("es");
                for (const key of ["pb-cart-unit-language:"+location.host,"pbful_lang_v1","pb_odoo_pos_box_barcode_language_v1"]) {
                    const value = localStorage.getItem(key);
                    if (value && /^(?:es|zh)/.test(value)) return value.startsWith("es");
                }
            } catch { /* Use the POS language until a suite preference is available. */ }
            return document.documentElement.lang.toLowerCase().startsWith("es");
        }
        const sizes = new ResizeObserver(schedule);
        function schedule() {
            if (!scheduled) {scheduled = true;queueMicrotask(refresh);}
        }
        function refresh() {
            scheduled = false;
            const next = document.querySelector(".product-screen");
            if (next) quantityMode();
            const pane = next?.querySelector(".rightpane");
            if (screen !== next || right !== pane) {
                if (screen) {
                    delete screen.dataset.pbPadLayout;
                    delete screen.dataset.pbKeypadHidden;
                }
                sizes.disconnect();
                screen = next; right = pane;
                if (screen) sizes.observe(screen);
                if (right) sizes.observe(right);
            }
            const pad = screen?.querySelector(".leftpane .subpads > .numpad");
            if (!pad || pad.children.length !== 16 || !pad.querySelector("button.numpad-qty")) {
                if (screen) screen.dataset.pbPadLayout = pad ? "native" : "pending";
                button.remove();head.remove();return;
            }
            const controls = screen.querySelector(".leftpane .pads .control-buttons");
            const bounds = right?.getBoundingClientRect();
            const compact = matchMedia("(max-width:640px)").matches || !controls?.getClientRects().length || !bounds?.width;
            screen.dataset.pbPadLayout = compact ? "compact" : "side";
            const existing = receiptButton();
            const more = compact ? screen.querySelector(".leftpane .actionpad .mobile-more-button") : null;
            const host = more?.parentElement || controls;
            if (existing?.getClientRects().length || !host) button.remove();
            else if (button.parentElement !== host) host.insertBefore(button, more || null);
            const receiptHidden = Boolean(screen.closest(".pb-numpad-hidden"));
            const hidden = existing ? receiptHidden : (savedHidden ?? receiptHidden);
            if (existing) delete screen.dataset.pbKeypadHidden;
            else screen.dataset.pbKeypadHidden = String(hidden);
            const spanish = isSpanish();
            const label = spanish ? "Teclado" : "键盘";
            const dismiss = spanish ? "Cerrar" : "关闭";
            if (buttonLabel.textContent !== label) buttonLabel.textContent = label;
            button.setAttribute("aria-label",label);
            button.title = label;
            button.setAttribute("aria-expanded",String(!hidden));
            if (compact) {head.remove();return;}
            screen.style.setProperty("--pb-pad-left", (bounds.left + 7) + "px");
            screen.style.setProperty("--pb-pad-width", Math.min(252,bounds.width - 14) + "px");
            screen.style.setProperty("--pb-pad-bottom", Math.max(7,innerHeight - bounds.bottom + 7) + "px");
            screen.style.setProperty("--pb-pad-height", Math.min(154,Math.max(80,bounds.height - 48)) + "px");
            if (head.parentNode !== pad.parentNode) pad.parentNode.append(head);
            close.hidden = !(button.isConnected || existing);
            if (close.textContent !== "×") close.textContent = "×";
            close.title = dismiss;close.setAttribute("aria-label",dismiss);
            const line = screen.querySelector(".orderline.selected");
            const product = line?.querySelector(".product-name .text-wrap,.product-name")?.textContent.trim();
            const active = pad.querySelector(".active");
            const qty = active?.classList.contains("numpad-qty") && line?.querySelector(".qty")?.textContent.trim();
            const caption = [product,active?.textContent.trim(),qty].filter(Boolean).join(" · ") || label;
            if (title.textContent !== caption) title.textContent = title.title = caption;
        }
        const structure = ".product-screen,.rightpane,.leftpane,.control-buttons,.subpads,.subpads > .numpad,.orderline.selected,.mobile-more-button,#pb-toggle-numpad-btn,#pb-cart-keypad-toggle";
        new MutationObserver(records=>{
            if (records.some(r=>{
                const el = r.target.nodeType === 1 ? r.target : r.target.parentElement;
                if (el?.closest(".pb-cart-pad-head")) return false;
                if (r.type === "attributes" && el?.matches(".pos,.point_of_sale,.leftpane,.rightpane,.control-buttons")) return true;
                if (el?.closest(".product-screen .subpads > .numpad,.product-screen .orderline.selected")) return true;
                if (r.type !== "childList") return false;
                if (el?.matches(".product-screen .subpads")) return true;
                return [...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1 && (n.matches(structure)||n.querySelector(structure)));
            })) schedule();
        }).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["class"]});
        window.addEventListener("pb-suite:language-change:v1",schedule);
        window.addEventListener("storage",event => { if (event.key === "pb-suite:language:v1") schedule(); });
        window.addEventListener("resize",schedule,{passive:true});
        refresh();
    }

})();
