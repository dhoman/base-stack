-- Add sort_order column to demo_todo_items table
ALTER TABLE demo_todo_items 
ADD COLUMN sort_order INTEGER;

-- Update existing items to have sort_order based on created_at
-- This ensures existing items maintain their current order
UPDATE demo_todo_items 
SET sort_order = (
  SELECT ROW_NUMBER() OVER (PARTITION BY list_id ORDER BY created_at)
  FROM (SELECT id, list_id, created_at FROM demo_todo_items) AS ordered_items
  WHERE ordered_items.id = demo_todo_items.id
);

-- Make sort_order NOT NULL after setting values
ALTER TABLE demo_todo_items 
ALTER COLUMN sort_order SET NOT NULL;

-- Add index for better performance when ordering
CREATE INDEX idx_demo_todo_items_list_id_sort_order ON demo_todo_items(list_id, sort_order);

-- Create function to automatically set sort_order for new demo items
CREATE OR REPLACE FUNCTION set_demo_todo_item_sort_order()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.sort_order IS NULL THEN
    -- Set sort_order to be the highest + 1 for this list
    SELECT COALESCE(MAX(sort_order), 0) + 1 
    INTO NEW.sort_order
    FROM demo_todo_items
    WHERE list_id = NEW.list_id;
  END IF;
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Add trigger to automatically set sort_order for new demo items
CREATE TRIGGER trigger_set_demo_todo_item_sort_order
  BEFORE INSERT ON demo_todo_items
  FOR EACH ROW EXECUTE FUNCTION set_demo_todo_item_sort_order();