-- タイムラインの確認用。3 人の記録を、同じ日をまたいで並べる。
-- 全員（ゲスト）の並び（食べた日の新しい順、同じ日は id の大きい順）：8・6・5・3・2・1・4・7
-- Saki がログインしているときの並び（Saki の 8・6・5・3 を外す）：2・1・4・7
-- 新しい 4 件がすべて Saki の記録なので、件数で絞ったあとに外すと、ログイン中の 1 ページ目が空になってしまう
INSERT INTO users (id, nickname)
VALUES ('20b622c8-dd31-46e8-8f1a-64009c7febe5', 'saki'),
       ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'あお'),
       ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'みどり');

-- 店1はコンビニ（業態1）、店2はカフェ（業態9）
INSERT INTO shops (id, shop_name, area_id, shop_kind_id, is_closed)
VALUES (1, 'セブンイレブン', 20, 1, false),
       (2, 'スタバ', 20, 9, false);

-- 商品1は分類4（肉・揚げ物）、商品2は分類1（ごはんもの）、商品3は分類10（ドリンク）
INSERT INTO items (id, shop_id, item_name, category_id, is_seasonal)
VALUES (1, 1, 'からあげ棒', 4, false),
       (2, 1, 'おにぎり', 1, false),
       (3, 2, 'Latte', 10, true);

INSERT INTO records (id, user_id, item_id, eaten_on, rating)
VALUES (1, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 1, '2026-11-20', 3),
       (2, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 3, '2026-11-20', 4),
       (3, '20b622c8-dd31-46e8-8f1a-64009c7febe5', 2, '2026-11-20', 5),
       (4, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 2, '2026-11-19', 2),
       (5, '20b622c8-dd31-46e8-8f1a-64009c7febe5', 1, '2026-11-21', 4),
       (6, '20b622c8-dd31-46e8-8f1a-64009c7febe5', 3, '2026-11-21', 3),
       (7, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 1, '2026-11-18', 5),
       (8, '20b622c8-dd31-46e8-8f1a-64009c7febe5', 1, '2026-11-22', 4);
