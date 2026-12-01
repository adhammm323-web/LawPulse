-- Move fullName from the profile tables to users, so every role (including admins) has a name.
-- Written by hand from `prisma migrate diff` so existing names are copied, not lost.

-- 1) add as nullable, 2) copy, 3) make NOT NULL
ALTER TABLE `users` ADD COLUMN `fullName` VARCHAR(80) NULL;

UPDATE `users` u JOIN `client_profiles` c ON c.`userId` = u.`id` SET u.`fullName` = c.`fullName`;
UPDATE `users` u JOIN `lawyer_profiles` l ON l.`userId` = u.`id` SET u.`fullName` = l.`fullName`;
UPDATE `users` SET `fullName` = 'Administrator' WHERE `fullName` IS NULL;

ALTER TABLE `users` MODIFY `fullName` VARCHAR(80) NOT NULL;
CREATE INDEX `users_fullName_idx` ON `users`(`fullName`);

-- Lawyer full-text search now covers title + bio; names are searched on users.fullName.
DROP INDEX `lawyer_profiles_fullName_bio_idx` ON `lawyer_profiles`;
CREATE FULLTEXT INDEX `lawyer_profiles_title_bio_idx` ON `lawyer_profiles`(`title`, `bio`);

ALTER TABLE `client_profiles` DROP COLUMN `fullName`;
ALTER TABLE `lawyer_profiles` DROP COLUMN `fullName`;
