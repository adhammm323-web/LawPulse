-- AlterTable
ALTER TABLE `reviews` ADD COLUMN `lawyerReply` VARCHAR(1000) NULL,
    ADD COLUMN `repliedAt` DATETIME(3) NULL,
    ADD COLUMN `reportReason` VARCHAR(300) NULL,
    ADD COLUMN `reportedAt` DATETIME(3) NULL;

-- CreateIndex
CREATE INDEX `reviews_reportedAt_idx` ON `reviews`(`reportedAt`);
