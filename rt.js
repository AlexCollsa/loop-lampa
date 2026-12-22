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
    function play(item) {
        if (!/^[a-f0-9]{32}$/.test(item.id)) return;
        if (window.AndroidJS && typeof window.AndroidJS.openBrowser === 'function') {
            try {
                window.AndroidJS.openBrowser('rutube://rutube.ru/video/' + item.id + '/');
                return;
            } catch (_) { L.Noty.show('Пробуем плеер Lampa…'); }
        }
        L.Noty.show('Открываем видео…');
        fetchJSON('play/options/' + item.id + '/?format=json', function (data) {
            var url = data.video_balancer && data.video_balancer.m3u8;
            if (!/^https:\/\/(?:[a-z0-9-]+\.)*(?:rutube\.ru|rtbcdn\.ru)\//i.test(url || '')) {
                return L.Noty.show('Этот ролик недоступен. Выберите другой');
            }
            L.Player.play({url: url, title: item.title});
        });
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
    L.Noty.show('LOOP · RUTUBE подключён');
})(window.Lampa);
