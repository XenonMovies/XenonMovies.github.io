/**
 * KuMapper — external stream sources merged into existing server groups (no duplicate Sub/Dub tabs).
 */
(function (window, $) {
  "use strict";

  if (!$) return;

  var API_BASE = "https://mapper.nekostream.site/api/mal/";

  var SOURCE_LABELS = {
    gogoanime: "Vidstream",
    anivibe: "Vibe-Stream",
    animepahe: "Kiwi-Stream"
  };

  var SOURCE_KEY_ALIASES = {
    "kiwi-stream": "animepahe",
    "vidstream": "gogoanime",
    "vibe-stream": "anivibe"
  };

  var TYPE_ALIASES = {
    sub: ["sub", "sub-1", "hsub"],
    dub: ["dub", "dub-1"]
  };

  function capitalize(str) {
    str = String(str || "");
    return str ? str.charAt(0).toUpperCase() + str.slice(1) : str;
  }

  function escAttr(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function generateSvId(name) {
    var code = String(name || "x").charCodeAt(0);
    var out = "";
    for (var i = 0; i < 3; i++) {
      out += String.fromCharCode((code + 100 * i) % 26 + 97);
    }
    return out;
  }

  function normalizeSourceKey(key) {
    key = String(key || "").toLowerCase();
    return SOURCE_KEY_ALIASES[key] || key;
  }

  /* Keys may carry a type suffix ("kiwi::sub") so sub/dub downloads render as separate groups. */
  function sourceLabel(key) {
    var parts = String(key || "").split("::");
    var base = normalizeSourceKey(parts[0]);
    var label = SOURCE_LABELS[base] || capitalize(base);
    if (parts[1]) label += " - " + (parts[1] === "dub" ? "Dub" : "Sub");
    return label;
  }

  function findTypeGroup($servers, bucket) {
    var aliases = TYPE_ALIASES[bucket] || [bucket];
    var i;
    for (i = 0; i < aliases.length; i++) {
      var $group = $servers.find('.type[data-type="' + aliases[i] + '"]').first();
      if ($group.length) return $group;
    }
    return $();
  }

  function ensureTypeGroup($servers, bucket) {
    var $group = findTypeGroup($servers, bucket);
    if ($group.length) return $group;

    var typeKey = bucket === "dub" ? "dub" : "sub";
    var label = bucket === "dub" ? "DUB" : "SUB";
    var icon = bucket === "dub" ? "fa-microphone" : "fa-closed-captioning";
    var html =
      '<div class="type" data-type="' + typeKey + '">' +
        '<label data-toggle="tooltip"><i class="fa-solid ' + icon + '"></i> ' + label + "</label>" +
        "<ul></ul>" +
      "</div>";
    $servers.append(html);
    return $servers.find('.type[data-type="' + typeKey + '"]').last();
  }

  function serverExists($ul, linkId, name) {
    if (linkId) {
      var hasLink = false;
      $ul.find("li[data-mapper=\"1\"]").each(function () {
        if ($(this).attr("data-link-id") === linkId) hasLink = true;
      });
      if (hasLink) return true;
    }
    name = $.trim(name);
    if (!name) return false;
    var exists = false;
    $ul.find("li[data-mapper=\"1\"]").each(function () {
      if ($.trim($(this).text()) === name) exists = true;
    });
    return exists;
  }

  function buildServerLi(meta, sourceKey, linkId) {
    var name = sourceLabel(sourceKey);
    return $(
      '<li data-mapper="1" data-ep-id="' + escAttr(meta.epId || "") + '" data-cmid="' + escAttr(meta.cmid || "") + '" ' +
        'data-sv-id="' + generateSvId(sourceKey) + '" data-link-id="' + escAttr(linkId) + '">' +
        name +
      "</li>"
    );
  }

  function buildDownloadLi(payload) {
    try {
      var encoded = btoa(JSON.stringify(payload));
      return $('<li class="ku-download-source" data-ku-download="' + encoded + '" data-ku-download-kind="mapper" hidden></li>');
    } catch (e) {
      return $();
    }
  }

  function mergeDownloadMap(target, sourceKey, bucket, downloadObj) {
    if (!downloadObj || typeof downloadObj !== "object") return;
    var normKey = normalizeSourceKey(sourceKey);
    var groupKey = bucket ? normKey + "::" + bucket : normKey;
    if (!target[groupKey]) target[groupKey] = {};
    Object.keys(downloadObj).forEach(function (label) {
      var url = downloadObj[label];
      if (!url) return;
      var chipLabel = label;
      if (String(label).toLowerCase() === String(normKey).toLowerCase() ||
          String(label).toLowerCase() === sourceLabel(normKey).toLowerCase()) {
        chipLabel = bucket === "dub" ? "Dub" : bucket === "sub" ? "Sub" : capitalize(bucket);
      }
      target[groupKey][chipLabel] = url;
    });
  }

  function stripPreviousMapper($root) {
    $root.find("li[data-mapper=\"1\"]").remove();
    $root.find(".ku-mapper-downloads").remove();
  }

  function appendGlobalDownloads($servers, allDownloads) {
    $servers.find(".ku-mapper-downloads").remove();
    var $dl = buildDownloadLi(allDownloads);
    if (!$dl.length) return;
    var $wrap = $('<div class="ku-mapper-downloads" hidden aria-hidden="true"><ul></ul></div>');
    $wrap.find("ul").append($dl);
    $servers.append($wrap);
  }

  function mergePayload($root, payload, meta) {
    var $servers = $root.find(".servers");
    if (!$servers.length) return;

    stripPreviousMapper($root);

    var allDownloads = {};

    Object.keys(payload).forEach(function (sourceKey) {
      if (sourceKey === "status") return;
      var entry = payload[sourceKey];
      if (!entry || typeof entry !== "object") return;
      var normKey = normalizeSourceKey(sourceKey);

      ["sub", "dub"].forEach(function (bucket) {
        var stream = entry[bucket];
        if (!stream || typeof stream !== "object") return;

        if (stream.download) {
          mergeDownloadMap(allDownloads, sourceKey, bucket, stream.download);
        }

        if (!stream.url) return;

        var $group = ensureTypeGroup($servers, bucket);
        var $ul = $group.find("ul").first();
        if (!$ul.length) return;

        var linkId = String(stream.url);
        var name = sourceLabel(normKey);
        if (serverExists($ul, linkId, name)) return;

        $ul.append(buildServerLi(meta, normKey, linkId));
      });
    });

    if (Object.keys(allDownloads).length) {
      appendGlobalDownloads($servers, allDownloads);
    }
  }

  var KuMapper = {
    enrich: function (rawHtml, $episode, done) {
      done = typeof done === "function" ? done : function (html) { return html; };
      rawHtml = rawHtml || "";

      var slug = $episode && $episode.length ? String($episode.data("slug") || "") : "";
      var mal = $episode && $episode.length ? String($episode.data("mal") || "") : "";
      var ts = $episode && $episode.length ? String($episode.data("timestamp") || "") : "";

      if (!slug || !mal || !ts) {
        done(rawHtml);
        return;
      }

      var $root = $("<div>").html(rawHtml);
      var meta = {
        epId: $root.find("li[data-ep-id]").first().attr("data-ep-id") || "",
        cmid: $root.find("li[data-cmid]").first().attr("data-cmid") || ""
      };

      $.ajax({
        url: API_BASE + encodeURIComponent(mal) + "/" + encodeURIComponent(slug) + "/" + encodeURIComponent(ts),
        method: "GET",
        dataType: "json",
        timeout: 12000
      }).done(function (payload) {
        try {
          if (!payload || typeof payload !== "object") {
            done(rawHtml);
            return;
          }
          mergePayload($root, payload, meta);
          done($root.html());
        } catch (err) {
          console.warn("[KuMapper]", err);
          done(rawHtml);
        }
      }).fail(function () {
        done(rawHtml);
      });
    },

    normalizeSourceKey: normalizeSourceKey,
    sourceLabel: sourceLabel
  };

  window.KuMapper = KuMapper;
})(window, window.jQuery);
