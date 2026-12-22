// LOOP • Lampa for Android TV. No external scripts, storage or account access.
(function (L) {
    'use strict';
    if (!L || window.loopRutube) return;
    window.loopRutube = true;
    var api = 'https://rutube.ru/api/';
    function safe(value) {
        return String(value || '').replace(/[<>&"'\u0000-\u001f]/g, ' ').slice(0, 120);
    }
    function fetchJSON(path, callback) {
        var client = new L.Reguest();
        client.timeout(15000);
        client.native(api + path, function (result) {
            try {
                callback(typeof result === 'string' ? JSON.parse(result) : result);
            } catch (_) { L.Noty.show('Не удалось прочитать ответ RUTUBE'); }
        }, function () { L.Noty.show('RUTUBE не ответил. Попробуйте ещё раз'); });
    }
    // In-app RUTUBE embed, preserving the official player, ads and access rules.
    var activePlayer = null;
    function play(item) {
        if (!/^[a-f0-9]{32}$/.test(item.id)) return;
        if (activePlayer) activePlayer.close();
        var origin = 'https://rutube.ru';
        var layer = document.createElement('div');
        layer.style.cssText = 'position:fixed;inset:0;z-index:2147483640;background:#000;display:flex;flex-direction:column;outline:0;';
        layer.tabIndex = 0;
        var bar = document.createElement('div');
        bar.style.cssText = 'flex:0 0 42px;display:flex;align-items:center;gap:14px;padding:0 18px;font:16px sans-serif;color:white;background:#151515;';
        var back = document.createElement('button');
        back.textContent = '‹ Назад';
        back.style.cssText = 'color:white;background:#303030;border:0;border-radius:6px;padding:6px 12px;font:inherit;';
        var label = document.createElement('span');
        label.textContent = item.title + ' · RUTUBE';
        label.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1';
        bar.appendChild(back);
        bar.appendChild(label);
        var frame = document.createElement('iframe');
        frame.title = item.title;
        frame.style.cssText = 'border:0;display:block;width:100%;flex:1;min-height:0;';
        frame.setAttribute('allow', 'autoplay; fullscreen; encrypted-media; picture-in-picture');
        frame.setAttribute('allowfullscreen', '');
        frame.setAttribute('tabindex', '-1');
        frame.src = origin + '/play/embed/' + item.id + '?autoplay=true';
        layer.appendChild(bar);
        layer.appendChild(frame);
        var ready = false, playing = false, ad = false, closed = false, timer;
        function cmd(type, data) {
            if (!closed && ready && frame.contentWindow) {
                frame.contentWindow.postMessage(JSON.stringify({type:type,data:data || {}}), origin);
            }
        }
        function close() {
            if (closed) return;
            cmd('player:pause');
            closed = true;
            clearTimeout(timer);
            window.removeEventListener('message', onMessage);
            window.removeEventListener('keydown', onKey, true);
            frame.src = 'about:blank';
            if (layer.parentNode) layer.parentNode.removeChild(layer);
            if (activePlayer && activePlayer.close === close) activePlayer = null;
            L.Controller.toggle('content');
        }
        function toggle() { if (ready && !ad) cmd(playing ? 'player:pause' : 'player:play'); }
        function seek(seconds) { if (!ad) cmd('player:relativelySeek',{time:seconds}); }
        function onKey(e) {
            var code = e.keyCode;
            if ([13, 32, 37, 39, 27, 8, 461, 10009, 179].indexOf(code) < 0) return;
            e.preventDefault(); e.stopImmediatePropagation();
            if ([27,8,461,10009].indexOf(code) >= 0) close();
            else if (code === 37) seek(-10);
            else if (code === 39) seek(10);
            else toggle();
        }
        function onMessage(e) {
            if (closed || e.origin !== origin || e.source !== frame.contentWindow) return;
            var m;
            try { m = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (_) { return; }
            if (!m || typeof m.type !== 'string') return;
            var d = m.data || {};
            if (m.type === 'player:ready') {
                ready = true; clearTimeout(timer);
                cmd('player:play');
            } else if (m.type === 'player:changeState') {
                playing = d.state === 'playing';
            } else if (m.type === 'player:adStart') {
                ad = true;
            } else if (m.type === 'player:adEnd') {
                ad = false;
            } else if (m.type === 'player:rollState') {
                ad = d.state === 'play';
            } else if (m.type === 'player:error') {
                clearTimeout(timer);
                label.textContent = 'RUTUBE: видео недоступно · Назад';
            }
        }
        back.onclick = close;
        activePlayer = {close:close};
        L.Controller.add('loop_rutube_player', {
            toggle: function () { layer.focus(); },
            enter: toggle, back: close,
            left: function () { seek(-10); },
            right: function () { seek(10); },
            up: function () {}, down: function () {}
        });
        window.addEventListener('message', onMessage);
        window.addEventListener('keydown', onKey, true);
        document.body.appendChild(layer);
        L.Controller.toggle('loop_rutube_player');
        timer = setTimeout(function () {
            if (!ready && !closed) label.textContent = 'RUTUBE: не удалось загрузить плеер · Назад';
        }, 25000);
    }
    function search(query) {
        L.Noty.show('Ищем на RUTUBE…');
        fetchJSON('search/video/?format=json&query=' + encodeURIComponent(query.slice(0, 100)), function (data) {
            var videos = (data.results || []).filter(function (v) {
                return /^[a-f0-9]{32}$/.test(v.id) && v.duration >= 600 && !v.is_livestream && !v.is_paid;
            }).slice(0, 24).map(function (v) {
                return {id:v.id, title:safe(v.title), subtitle:Math.floor(v.duration/60) + ' мин · ' + safe((v.author||{}).name)};
            });
            if (!videos.length) return L.Noty.show('На RUTUBE не найдено длинных видео');
            L.Select.show({title:'RUTUBE · ' + safe(query), items:videos,
                onSelect:function (item) { L.Controller.toggle('content'); play(item); },
                onBack:function () { L.Controller.toggle('content'); }
            });
        });
    }
    L.Listener.follow('full', function (e) {
        if (e.type !== 'complite') return;
        var card = e.data.movie, root = e.object.activity.render();
        if (!card || root.find('.view--loop').length) return;
        var btn = $('<div class="full-start__button selector view--loop"><span>RUTUBE</span></div>');
        btn.on('hover:enter', function () {
            var name = card.title || card.name || card.original_title || card.original_name;
            L.Select.show({title:'Видео на RUTUBE',items:[
                {title:'Поиск: ' + safe(name), query:name},
                {title:'Кино · Мосфильм', query:'Мосфильм'},
                {title:'Сериалы · Мосфильм', query:'Мосфильм сериал серия'},
                {title:'Сериалы · Смотрим', query:'Смотрим сериал 1 серия'}
            ],onSelect:function (v) { L.Controller.toggle('content'); search(v.query); },
            onBack:function () { L.Controller.toggle('content'); }});
        });
        root.find('.full-start-new__buttons').first().prepend(btn);
    });
    L.Noty.show('LOOP · RUTUBE 2.0 подключён');
})(window.Lampa);
