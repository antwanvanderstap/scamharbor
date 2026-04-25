-- Add 'ip' to the attributes type enum
ALTER TABLE attributes DROP CONSTRAINT attributes_type_check;
ALTER TABLE attributes ADD CONSTRAINT attributes_type_check
  CHECK (type IN ('url','username','phone','email','phrase','domain','hashtag','ip'));
