-- Avatar requests resolve assets by URL; without this index every lookup
-- scanned the whole assets table.
CREATE INDEX idx_assets_url ON assets (url);
