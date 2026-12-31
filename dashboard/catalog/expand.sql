-- Run inside the fixture transaction or via psql -1 against an existing StrataDB lab.
CREATE TEMP TABLE catalog_seed(id int PRIMARY KEY, name text, category text, price int, quantity int) ON COMMIT DROP;
INSERT INTO catalog_seed VALUES
(1, 'Merlot Top Handle', 'Bags', 12900, 76),
(2, 'Tom Ford Lost Cherry', 'Fragrance', 17990, 98),
(3, 'Fujifilm X100VI', 'Cameras', 149990, 120),
(4, 'Beoplay EX · Gold', 'Earbuds', 22900, 12),
(5, 'Cartier Tank Louis', 'Watches', 385000, 168),
(6, 'Walnut Turntable', 'Audio', 24990, 28),
(7, 'Coach Tabby · Cocoa', 'Bags', 34990, 65),
(8, 'Byredo Blanche', 'Fragrance', 14500, 0),
(9, 'Instax Mini Evo · Brown', 'Cameras', 19990, 6),
(10, 'Marshall Minor III · Burgundy', 'Earbuds', 10990, 43),
(11, 'Brass Dome Lamp', 'Objects', 5490, 80),
(12, 'Amber Tortoise Frames', 'Accessories', 4490, 117),
(13, 'Le Labo Santal 33', 'Fragrance', 14990, 21),
(14, 'Midnight Crescent Bag', 'Bags', 9790, 58),
(15, 'Leica Q3', 'Cameras', 539000, 95),
(16, 'AirPods Pro', 'Earbuds', 18990, 132),
(17, 'Marshall Stanmore III', 'Audio', 39990, 36),
(18, 'Cognac Leather Journal', 'Objects', 2290, 73),
(19, 'Omega Speedmaster', 'Watches', 365000, 110),
(20, 'Oxblood Card Wallet', 'Accessories', 3490, 14),
(21, 'Sandstone Satchel', 'Bags', 15890, 51),
(22, 'Jo Malone Cologne', 'Fragrance', 6200, 42),
(23, 'Nikon Film SLR', 'Cameras', 26900, 125),
(24, 'Nothing Ear · White', 'Earbuds', 9999, 29),
(25, 'Byredo Mojave Ghost', 'Fragrance', 12490, 66),
(26, 'Instax Mini 11 · Blush', 'Cameras', 6499, 103),
(27, 'Sony WF-1000XM5 · Rose', 'Earbuds', 19990, 7),
(28, 'Bottega Veneta Andiamo', 'Bags', 279000, 44),
(29, 'Junghans Max Bill', 'Watches', 68900, 81),
(30, 'Como Portable Lamp', 'Objects', 12900, 118),
(31, 'AirPods Max · Silver', 'Audio', 49900, 22),
(32, 'Loewe Puzzle · Ochre', 'Bags', 169000, 59),
(33, 'Replica Afternoon Delight', 'Fragrance', 8400, 0),
(34, 'Parker Duofold', 'Objects', 36900, 133),
(35, 'Hasselblad Studio Kit', 'Cameras', 99500, 37),
(36, 'Sony Wireless · Onyx', 'Earbuds', 14990, 74),
(37, 'Dior Sauvage', 'Fragrance', 9800, 111),
(38, 'Chestnut Boston Bag', 'Bags', 8790, 15),
(39, 'Vintage Gold Dress Watch', 'Watches', 79900, 52),
(40, 'Harrwitz Chess Set', 'Objects', 18900, 89),
(41, 'B&O Beo Grace', 'Earbuds', 39990, 126),
(42, 'Olympus Pocket Camera', 'Cameras', 42900, 30),
(43, 'Beosound Balance', 'Audio', 189000, 67),
(44, 'YSL Libre', 'Fragrance', 8499, 104),
(45, 'Bordeaux Mini Bag', 'Bags', 11490, 8),
(46, 'Silver Cabin Case', 'Accessories', 34900, 45),
(47, 'Tom Dixon Bell Lamp', 'Objects', 21900, 82),
(48, 'Marshall Motif ANC', 'Earbuds', 16490, 119),
(49, 'Maroon Leather Tote', 'Bags', 12990, 23),
(50, 'Byredo Bal d’Afrique', 'Fragrance', 14990, 60),
(51, 'Nikon FM · 50 mm', 'Cameras', 29900, 97),
(52, 'Montegrappa Fountain Pen', 'Objects', 12900, 0),
(53, 'Tissot PRX · Emerald', 'Watches', 41900, 38),
(54, 'Beats Studio Buds · Red', 'Earbuds', 11990, 75),
(55, 'Sony Walkman', 'Audio', 12490, 112),
(56, 'Replica Matcha Meditation', 'Fragrance', 8200, 16),
(57, 'Bode Shoulder Bag', 'Bags', 16900, 53),
(58, 'Instax Mini Evo · Black', 'Cameras', 19990, 90),
(59, 'Amber Glass Lamp', 'Objects', 7290, 127),
(60, 'Omega Heritage', 'Watches', 179000, 31);
LOCK TABLE products IN SHARE ROW EXCLUSIVE MODE;
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM warehouses WHERE warehouse_id=1 AND warehouse_name='Store')
    OR EXISTS (SELECT FROM products p LEFT JOIN catalog_seed s ON p.product_id=s.id
        WHERE s.id IS NULL OR p.sku <> 'S'||s.id OR p.product_name <> s.name OR p.unit_price <> s.price)
  THEN RAISE EXCEPTION 'Unrecognized catalog. Use a dedicated StrataDB demo database.';
  END IF;
END $$;
INSERT INTO categories(category_name) SELECT DISTINCT category FROM catalog_seed ON CONFLICT DO NOTHING;
INSERT INTO products(product_id,sku,product_name,unit_price,category_id)
SELECT s.id,'S'||s.id,s.name,s.price,c.category_id FROM catalog_seed s
JOIN categories c ON c.category_name=s.category
ON CONFLICT (product_id) DO UPDATE SET category_id=excluded.category_id;
INSERT INTO inventory(product_id,warehouse_id,quantity)
SELECT id,1,quantity FROM catalog_seed ON CONFLICT (product_id,warehouse_id) DO NOTHING;
SELECT setval(pg_get_serial_sequence('products','product_id'),greatest(max(product_id),
    (SELECT last_value FROM products_product_id_seq))) FROM products;
