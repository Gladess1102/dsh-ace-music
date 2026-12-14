/**
 * DSH 客户端插件的包装层（由 scripts/build-client.mjs 注入 CSS 与 app 源码）。
 * 构建时把 /*__CSS__*\/ 与 /*__APP__*\/ 换成正文字面量。
 */
window.__ModuleLoader__.load({
  id: "dsh-ace-music",
  factory: function (require) {
    var module = { exports: {} };
    var exports = module.exports;
    var React = require("react");

    var CSS = /*__CSS__*/;
    var ACE_APP = /*__APP__*/;

    function rpc(method, params) {
      return fetch("/api/ace-music/rpc", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ method: method, params: params || {} })
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (json) {
          if (!res.ok || json.ok === false) {
            var err = new Error(json.error || ("HTTP " + res.status));
            err.detail = json;
            throw err;
          }
          return json;
        });
      });
    }

    var api = {
      call: rpc,
      audioUrl: function (id, fmt) {
        return "/api/ace-music/audio?id=" + encodeURIComponent(id) + "&fmt=" + (fmt || "mp3");
      },
      imgUrl: function (u) {
        return "/api/ace-music/img?u=" + encodeURIComponent(u);
      }
    };

    function Panel() {
      var hostRef = React.useRef(null);
      React.useEffect(function () {
        var host = hostRef.current;
        if (!host) return undefined;
        var shadow = host.shadowRoot || host.attachShadow({ mode: "open" });
        var style = document.createElement("style");
        style.textContent = CSS;
        shadow.appendChild(style);
        var container = document.createElement("div");
        container.style.height = "100%";
        container.setAttribute("data-ace-music-root", "1");
        shadow.appendChild(container);
        var dispose = ACE_APP(container, api);
        return function () {
          try { if (dispose) dispose(); } catch (e) { /* 卸载失败不影响宿主 */ }
          shadow.innerHTML = "";
        };
      }, []);
      return React.createElement("div", {
        ref: hostRef,
        "data-ace-music-panel": "1",
        style: { height: "100%", minHeight: 0, display: "flex", flexDirection: "column" }
      });
    }

    function Icon(props) {
      var size = (props && props.size) || 16;
      return React.createElement("svg", {
        viewBox: "0 0 16 16", width: size, height: size, fill: "none",
        stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round", strokeLinejoin: "round",
        "aria-hidden": "true"
      },
        React.createElement("path", { d: "M6 3.2v8.2a1.9 1.9 0 1 1-1.2-1.77" }),
        React.createElement("path", { d: "M6 3.2l6-1.2v8.1a1.9 1.9 0 1 1-1.2-1.77" })
      );
    }

    function apply(ctx) {
      if (!ctx.slots) {
        console.error("[dsh-ace-music] slots service unavailable");
        return;
      }
      try {
        ctx.slots.inject("sidebar.panellist", function () {
          return ctx.slots.register({
            name: "sidebar.panellist",
            id: "ace-music",
            order: 28,
            label: "ACE Music"
          }, Icon);
        });
        console.log("[dsh-ace-music] sidebar.panellist registered");
      } catch (err) {
        console.error("[dsh-ace-music] sidebar.panellist registration failed", err);
      }
      try {
        ctx.slots.inject("main", function () {
          return ctx.slots.register({ name: "main", key: "ace-music" }, Panel);
        });
        console.log("[dsh-ace-music] main panel registered");
      } catch (err) {
        console.error("[dsh-ace-music] main panel registration failed", err);
      }
    }

    exports.apply = apply;
    exports.inject = ["slots"];
    return module.exports;
  }
});
