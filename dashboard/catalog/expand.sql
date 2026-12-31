-- Run inside the fixture transaction or via psql -1 against an existing StrataDB lab.
CREATE TEMP TABLE catalog_seed(id int PRIMARY KEY, name text, category text, price int, quantity int) ON COMMIT DROP;
INSERT INTO catalog_seed VALUES
(1, 'AirPods Max', 'Audio', 24990, 76),
(2, 'Milano Leather Bag', 'Accessories', 12500, 98),
(3, 'New Balance 530', 'Footwear', 8999, 120),
(4, 'Byredo Eau de Parfum', 'Fragrance', 7200, 12),
(5, 'Essential Cotton Tee', 'Apparel', 1499, 168),
(6, 'AirPods Pro', 'Audio', 18990, 28),
(7, 'Marshall Home Speaker', 'Audio', 26999, 65),
(8, 'Classic Wired Earbuds', 'Audio', 1790, 102),
(9, 'Retro Cassette Player', 'Audio', 3299, 6),
(10, 'Silver Music Player', 'Audio', 5490, 43),
(11, 'Sand Wireless Headphones', 'Audio', 8999, 80),
(12, 'Marshall On-Ear Headphones', 'Audio', 11990, 117),
(13, 'Blush JBL Headphones', 'Audio', 4499, 21),
(14, 'Canvas Carryall', 'Accessories', 2499, 58),
(15, 'Noir Sunglasses', 'Accessories', 1990, 95),
(16, 'Sculpted Gold Hoops', 'Accessories', 1299, 132),
(17, 'Dune Stacking Rings', 'Accessories', 1799, 36),
(18, 'Metro Backpack', 'Accessories', 3499, 73),
(19, 'Cherry Patent Bag', 'Accessories', 5490, 110),
(20, 'Navy Travel Tote', 'Accessories', 6999, 14),
(21, 'Suede Shopper', 'Accessories', 4799, 51),
(22, 'Classic Cap', 'Accessories', 999, 0),
(23, 'Cloud Court Sneakers', 'Footwear', 3990, 125),
(24, 'Taupe Suede Clogs', 'Footwear', 7499, 29),
(25, 'Ruby Ballet Flats', 'Footwear', 2899, 66),
(26, 'Adidas Gazelle Burgundy', 'Footwear', 10999, 103),
(27, 'Puma Speedcat Red', 'Footwear', 9999, 7),
(28, 'Silver Running Shoes', 'Footwear', 8990, 44),
(29, 'Black Platform Boots', 'Footwear', 7890, 81),
(30, 'White Classic Clogs', 'Footwear', 3299, 118),
(31, 'Chestnut Slippers', 'Footwear', 2599, 22),
(32, 'Coco Mademoiselle', 'Fragrance', 11800, 59),
(33, 'Dior Sauvage', 'Fragrance', 9800, 0),
(34, 'Tom Ford Lost Cherry', 'Fragrance', 17990, 133),
(35, 'Jo Malone Cologne', 'Fragrance', 6200, 37),
(36, 'Le Labo Santal 33', 'Fragrance', 14990, 74),
(37, 'YSL Libre', 'Fragrance', 8499, 111),
(38, 'Oversized Grey Hoodie', 'Apparel', 2490, 15),
(39, 'Relaxed Blue Denim', 'Apparel', 3199, 52),
(40, 'Navy Crewneck', 'Apparel', 1999, 89),
(41, 'Cocoa Zip Hoodie', 'Apparel', 2799, 126),
(42, 'Cable Knit Sweater', 'Apparel', 3699, 30),
(43, 'Forest Track Jacket', 'Apparel', 4399, 67),
(44, 'Black Biker Jacket', 'Apparel', 7999, 104),
(45, 'Oxford Stripe Shirt', 'Apparel', 1899, 8),
(46, 'Light Wash Denim Jacket', 'Apparel', 3290, 45),
(47, 'Pink iPhone 15', 'Electronics', 54900, 82),
(48, 'Instax Mini Camera', 'Electronics', 6499, 119),
(49, 'Kindle Paperwhite', 'Electronics', 13999, 23),
(50, 'Pocket Digital Camera', 'Electronics', 9499, 60),
(51, 'Striped Ceramic Mug', 'Home', 790, 97),
(52, 'Amber Candle Duo', 'Home', 1399, 0),
(53, 'Sage Throw Blanket', 'Home', 2190, 38),
(54, 'Rose Travel Tumbler', 'Home', 2499, 75),
(55, 'Dyson Airwrap', 'Beauty', 42900, 112),
(56, 'Dior Lip Oil', 'Beauty', 3790, 16),
(57, 'Lip Butter Balm Set', 'Beauty', 3499, 53),
(58, 'Rhode Glazing Milk', 'Beauty', 2990, 90),
(59, 'Gisou Hair Oil', 'Beauty', 3299, 127),
(60, 'Aesop Hand Wash', 'Beauty', 2590, 31);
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
