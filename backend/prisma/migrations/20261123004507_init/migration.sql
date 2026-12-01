-- CreateTable
CREATE TABLE `users` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `email` VARCHAR(190) NOT NULL,
    `phone` VARCHAR(20) NOT NULL,
    `passwordHash` VARCHAR(255) NOT NULL,
    `role` ENUM('CLIENT', 'LAWYER', 'ADMIN') NOT NULL,
    `status` ENUM('ACTIVE', 'SUSPENDED', 'DELETED') NOT NULL DEFAULT 'ACTIVE',
    `suspendReason` VARCHAR(300) NULL,
    `lastLoginAt` DATETIME(3) NULL,
    `passwordChangedAt` DATETIME(3) NULL,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `users_email_key`(`email`),
    INDEX `users_role_status_idx`(`role`, `status`),
    INDEX `users_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `client_profiles` (
    `userId` INTEGER NOT NULL,
    `fullName` VARCHAR(80) NOT NULL,
    `city` VARCHAR(80) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `lawyer_profiles` (
    `userId` INTEGER NOT NULL,
    `fullName` VARCHAR(80) NOT NULL,
    `barEmail` VARCHAR(190) NOT NULL,
    `age` TINYINT UNSIGNED NOT NULL,
    `title` VARCHAR(120) NULL,
    `bio` TEXT NULL,
    `languages` VARCHAR(120) NOT NULL DEFAULT 'Arabic, English',
    `yearsExperience` TINYINT UNSIGNED NULL,
    `location` VARCHAR(120) NOT NULL DEFAULT 'Egypt',
    `consultationMode` ENUM('ONLINE', 'IN_PERSON', 'BOTH') NOT NULL DEFAULT 'BOTH',
    `consultationFee` DECIMAL(12, 2) NULL,
    `currency` CHAR(3) NOT NULL DEFAULT 'EGP',
    `responseTime` VARCHAR(60) NULL,
    `photoKey` VARCHAR(255) NULL,
    `verificationStatus` ENUM('DRAFT', 'PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'DRAFT',
    `rejectionReason` VARCHAR(300) NULL,
    `submittedAt` DATETIME(3) NULL,
    `reviewedById` INTEGER NULL,
    `reviewedAt` DATETIME(3) NULL,
    `ratingAvg` DECIMAL(3, 2) NOT NULL DEFAULT 0,
    `ratingCount` INTEGER NOT NULL DEFAULT 0,
    `isPremium` BOOLEAN NOT NULL DEFAULT false,
    `premiumUntil` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `lawyer_profiles_barEmail_key`(`barEmail`),
    INDEX `lawyer_profiles_verificationStatus_ratingAvg_idx`(`verificationStatus`, `ratingAvg`),
    INDEX `lawyer_profiles_reviewedById_idx`(`reviewedById`),
    FULLTEXT INDEX `lawyer_profiles_fullName_bio_idx`(`fullName`, `bio`),
    PRIMARY KEY (`userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `specializations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(80) NOT NULL,
    `slug` VARCHAR(80) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `specializations_name_key`(`name`),
    UNIQUE INDEX `specializations_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `lawyer_specializations` (
    `lawyerId` INTEGER NOT NULL,
    `specializationId` INTEGER NOT NULL,

    INDEX `lawyer_specializations_specializationId_idx`(`specializationId`),
    PRIMARY KEY (`lawyerId`, `specializationId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `verification_documents` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `lawyerId` INTEGER NOT NULL,
    `type` ENUM('BAR_CARD', 'NATIONAL_ID', 'OTHER') NOT NULL,
    `originalName` VARCHAR(200) NOT NULL,
    `storageKey` VARCHAR(255) NOT NULL,
    `mimeType` VARCHAR(100) NOT NULL,
    `sizeBytes` INTEGER UNSIGNED NOT NULL,
    `sha256` CHAR(64) NOT NULL,
    `uploadedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `verification_documents_storageKey_key`(`storageKey`),
    INDEX `verification_documents_lawyerId_idx`(`lawyerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `refresh_tokens` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NOT NULL,
    `tokenHash` CHAR(64) NOT NULL,
    `familyId` CHAR(36) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,
    `replacedById` INTEGER NULL,
    `userAgent` VARCHAR(255) NULL,
    `ip` VARCHAR(45) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `refresh_tokens_tokenHash_key`(`tokenHash`),
    UNIQUE INDEX `refresh_tokens_replacedById_key`(`replacedById`),
    INDEX `refresh_tokens_userId_idx`(`userId`),
    INDEX `refresh_tokens_familyId_idx`(`familyId`),
    INDEX `refresh_tokens_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `consultations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `clientId` INTEGER NOT NULL,
    `lawyerId` INTEGER NOT NULL,
    `issueType` ENUM('CRIMINAL', 'FAMILY', 'BUSINESS', 'CONTRACT_REVIEW') NOT NULL,
    `requestedStart` DATETIME(3) NOT NULL,
    `mode` ENUM('ONLINE', 'IN_PERSON', 'BOTH') NOT NULL DEFAULT 'ONLINE',
    `description` VARCHAR(500) NOT NULL,
    `status` ENUM('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED', 'COMPLETED') NOT NULL DEFAULT 'PENDING',
    `responseNote` VARCHAR(500) NULL,
    `respondedAt` DATETIME(3) NULL,
    `cancelReason` VARCHAR(300) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `consultations_clientId_createdAt_idx`(`clientId`, `createdAt`),
    INDEX `consultations_lawyerId_status_requestedStart_idx`(`lawyerId`, `status`, `requestedStart`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cases` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `consultationId` INTEGER NULL,
    `clientId` INTEGER NOT NULL,
    `lawyerId` INTEGER NOT NULL,
    `title` VARCHAR(120) NOT NULL,
    `status` ENUM('OPEN', 'IN_PROGRESS', 'UNDER_REVIEW', 'CLOSED') NOT NULL DEFAULT 'OPEN',
    `nextAction` VARCHAR(120) NULL,
    `dueDate` DATE NULL,
    `closedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `cases_consultationId_key`(`consultationId`),
    INDEX `cases_lawyerId_status_updatedAt_idx`(`lawyerId`, `status`, `updatedAt`),
    INDEX `cases_clientId_updatedAt_idx`(`clientId`, `updatedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `case_updates` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `caseId` INTEGER NOT NULL,
    `authorId` INTEGER NOT NULL,
    `note` VARCHAR(1000) NOT NULL,
    `visibleToClient` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `case_updates_caseId_createdAt_idx`(`caseId`, `createdAt`),
    INDEX `case_updates_authorId_idx`(`authorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `appointments` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `clientId` INTEGER NOT NULL,
    `lawyerId` INTEGER NOT NULL,
    `caseId` INTEGER NULL,
    `consultationId` INTEGER NULL,
    `label` VARCHAR(120) NOT NULL,
    `startsAt` DATETIME(3) NOT NULL,
    `endsAt` DATETIME(3) NOT NULL,
    `mode` ENUM('ONLINE', 'IN_PERSON', 'BOTH') NOT NULL DEFAULT 'ONLINE',
    `status` ENUM('SCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW') NOT NULL DEFAULT 'SCHEDULED',
    `cancelReason` VARCHAR(300) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `appointments_lawyerId_startsAt_idx`(`lawyerId`, `startsAt`),
    INDEX `appointments_clientId_startsAt_idx`(`clientId`, `startsAt`),
    INDEX `appointments_caseId_idx`(`caseId`),
    INDEX `appointments_consultationId_idx`(`consultationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `lawyer_availability` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `lawyerId` INTEGER NOT NULL,
    `weekday` TINYINT UNSIGNED NOT NULL,
    `startTime` TIME(0) NOT NULL,
    `endTime` TIME(0) NOT NULL,

    UNIQUE INDEX `lawyer_availability_lawyerId_weekday_startTime_key`(`lawyerId`, `weekday`, `startTime`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `reviews` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `consultationId` INTEGER NOT NULL,
    `clientId` INTEGER NOT NULL,
    `lawyerId` INTEGER NOT NULL,
    `rating` TINYINT UNSIGNED NOT NULL,
    `comment` VARCHAR(1000) NULL,
    `status` ENUM('PUBLISHED', 'HIDDEN') NOT NULL DEFAULT 'PUBLISHED',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `reviews_consultationId_key`(`consultationId`),
    INDEX `reviews_lawyerId_status_createdAt_idx`(`lawyerId`, `status`, `createdAt`),
    INDEX `reviews_clientId_idx`(`clientId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `documents` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `ownerId` INTEGER NOT NULL,
    `consultationId` INTEGER NULL,
    `caseId` INTEGER NULL,
    `originalName` VARCHAR(200) NOT NULL,
    `description` VARCHAR(200) NULL,
    `storageKey` VARCHAR(255) NOT NULL,
    `mimeType` VARCHAR(100) NOT NULL,
    `sizeBytes` INTEGER UNSIGNED NOT NULL,
    `sha256` CHAR(64) NOT NULL,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `documents_storageKey_key`(`storageKey`),
    INDEX `documents_ownerId_createdAt_idx`(`ownerId`, `createdAt`),
    INDEX `documents_consultationId_idx`(`consultationId`),
    INDEX `documents_caseId_idx`(`caseId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `conversations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `clientId` INTEGER NOT NULL,
    `lawyerId` INTEGER NOT NULL,
    `consultationId` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `conversations_lawyerId_idx`(`lawyerId`),
    UNIQUE INDEX `conversations_clientId_lawyerId_consultationId_key`(`clientId`, `lawyerId`, `consultationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `messages` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `conversationId` INTEGER NOT NULL,
    `senderId` INTEGER NOT NULL,
    `body` VARCHAR(2000) NOT NULL,
    `readAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `messages_conversationId_id_idx`(`conversationId`, `id`),
    INDEX `messages_senderId_idx`(`senderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `complaints` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `ref` VARCHAR(20) NULL,
    `userId` INTEGER NOT NULL,
    `subject` VARCHAR(100) NOT NULL,
    `category` ENUM('PLATFORM_ISSUE', 'CONSULTATION', 'PAYMENT_ESCROW', 'LAWYER_SERVICE', 'SUGGESTION') NOT NULL,
    `details` VARCHAR(2000) NOT NULL,
    `status` ENUM('OPEN', 'IN_REVIEW', 'RESOLVED', 'REJECTED') NOT NULL DEFAULT 'OPEN',
    `handlerTeam` ENUM('SUPPORT', 'TECH', 'PAYMENTS', 'LEGAL_REVIEW') NULL,
    `assignedAdminId` INTEGER NULL,
    `relatedConsultationId` INTEGER NULL,
    `relatedPaymentId` INTEGER NULL,
    `resolvedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `complaints_ref_key`(`ref`),
    INDEX `complaints_userId_createdAt_idx`(`userId`, `createdAt`),
    INDEX `complaints_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `complaints_assignedAdminId_idx`(`assignedAdminId`),
    INDEX `complaints_relatedConsultationId_idx`(`relatedConsultationId`),
    INDEX `complaints_relatedPaymentId_idx`(`relatedPaymentId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `complaint_responses` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `complaintId` INTEGER NOT NULL,
    `adminId` INTEGER NOT NULL,
    `message` VARCHAR(2000) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `complaint_responses_complaintId_createdAt_idx`(`complaintId`, `createdAt`),
    INDEX `complaint_responses_adminId_idx`(`adminId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notifications` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NOT NULL,
    `type` ENUM('CONSULTATION', 'CASE', 'APPOINTMENT', 'PAYMENT', 'VERIFICATION', 'COMPLAINT', 'REVIEW', 'SYSTEM') NOT NULL,
    `title` VARCHAR(120) NOT NULL,
    `body` VARCHAR(500) NOT NULL,
    `link` VARCHAR(200) NULL,
    `readAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `notifications_userId_readAt_createdAt_idx`(`userId`, `readAt`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `faqs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `question` VARCHAR(200) NOT NULL,
    `answer` TEXT NOT NULL,
    `category` VARCHAR(60) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isPublished` BOOLEAN NOT NULL DEFAULT true,
    `createdById` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `faqs_isPublished_sortOrder_idx`(`isPublished`, `sortOrder`),
    INDEX `faqs_createdById_idx`(`createdById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `contact_messages` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NULL,
    `fullName` VARCHAR(80) NOT NULL,
    `email` VARCHAR(190) NOT NULL,
    `message` VARCHAR(2000) NOT NULL,
    `status` ENUM('NEW', 'READ', 'ANSWERED') NOT NULL DEFAULT 'NEW',
    `handledById` INTEGER NULL,
    `handledAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `contact_messages_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `contact_messages_userId_idx`(`userId`),
    INDEX `contact_messages_handledById_idx`(`handledById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `legal_resources` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(120) NOT NULL,
    `kind` ENUM('LAW', 'RULINGS', 'GUIDE', 'TEMPLATE') NOT NULL,
    `sourceUrl` VARCHAR(500) NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payments` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `ref` VARCHAR(30) NOT NULL,
    `clientId` INTEGER NOT NULL,
    `lawyerId` INTEGER NOT NULL,
    `consultationId` INTEGER NULL,
    `purpose` ENUM('CONSULTATION', 'SUBSCRIPTION') NOT NULL DEFAULT 'CONSULTATION',
    `amount` DECIMAL(12, 2) NOT NULL,
    `currency` CHAR(3) NOT NULL DEFAULT 'EGP',
    `provider` VARCHAR(30) NOT NULL,
    `providerPaymentId` VARCHAR(120) NULL,
    `idempotencyKey` VARCHAR(80) NOT NULL,
    `status` ENUM('PENDING', 'SUCCEEDED', 'FAILED', 'REFUNDED') NOT NULL DEFAULT 'PENDING',
    `failureReason` VARCHAR(300) NULL,
    `succeededAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `payments_ref_key`(`ref`),
    UNIQUE INDEX `payments_providerPaymentId_key`(`providerPaymentId`),
    INDEX `payments_lawyerId_status_idx`(`lawyerId`, `status`),
    INDEX `payments_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `payments_consultationId_idx`(`consultationId`),
    UNIQUE INDEX `payments_clientId_idempotencyKey_key`(`clientId`, `idempotencyKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `escrow_transactions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `lawyerId` INTEGER NOT NULL,
    `paymentId` INTEGER NULL,
    `payoutId` INTEGER NULL,
    `type` ENUM('HOLD', 'RELEASE', 'REFUND', 'PAYOUT') NOT NULL,
    `amount` DECIMAL(12, 2) NOT NULL,
    `currency` CHAR(3) NOT NULL DEFAULT 'EGP',
    `createdById` INTEGER NULL,
    `note` VARCHAR(300) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `escrow_transactions_lawyerId_type_idx`(`lawyerId`, `type`),
    INDEX `escrow_transactions_payoutId_idx`(`payoutId`),
    INDEX `escrow_transactions_createdById_idx`(`createdById`),
    UNIQUE INDEX `escrow_transactions_paymentId_type_key`(`paymentId`, `type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payouts` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `lawyerId` INTEGER NOT NULL,
    `amount` DECIMAL(12, 2) NOT NULL,
    `currency` CHAR(3) NOT NULL DEFAULT 'EGP',
    `status` ENUM('REQUESTED', 'PAID', 'FAILED') NOT NULL DEFAULT 'REQUESTED',
    `provider` VARCHAR(30) NULL,
    `providerRef` VARCHAR(120) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `payouts_providerRef_key`(`providerRef`),
    INDEX `payouts_lawyerId_status_idx`(`lawyerId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `webhook_events` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `provider` VARCHAR(30) NOT NULL,
    `eventId` VARCHAR(120) NOT NULL,
    `type` VARCHAR(80) NOT NULL,
    `payload` JSON NOT NULL,
    `processedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `webhook_events_provider_eventId_key`(`provider`, `eventId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_search_history` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NOT NULL,
    `query` VARCHAR(1000) NOT NULL,
    `resultCount` INTEGER NOT NULL DEFAULT 0,
    `results` JSON NULL,
    `provider` VARCHAR(40) NOT NULL,
    `latencyMs` INTEGER NULL,
    `status` ENUM('SUCCEEDED', 'FAILED') NOT NULL,
    `errorCode` VARCHAR(60) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ai_search_history_userId_createdAt_idx`(`userId`, `createdAt`),
    INDEX `ai_search_history_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_document_analyses` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NOT NULL,
    `documentId` INTEGER NULL,
    `inputSha256` CHAR(64) NOT NULL,
    `inputChars` INTEGER NOT NULL,
    `entities` JSON NULL,
    `provider` VARCHAR(40) NOT NULL,
    `latencyMs` INTEGER NULL,
    `status` ENUM('SUCCEEDED', 'FAILED') NOT NULL,
    `errorCode` VARCHAR(60) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ai_document_analyses_userId_createdAt_idx`(`userId`, `createdAt`),
    INDEX `ai_document_analyses_documentId_idx`(`documentId`),
    INDEX `ai_document_analyses_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `audit_logs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `actorId` INTEGER NULL,
    `action` VARCHAR(60) NOT NULL,
    `entityType` VARCHAR(40) NOT NULL,
    `entityId` VARCHAR(40) NOT NULL,
    `before` JSON NULL,
    `after` JSON NULL,
    `ip` VARCHAR(45) NULL,
    `requestId` CHAR(36) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `audit_logs_entityType_entityId_idx`(`entityType`, `entityId`),
    INDEX `audit_logs_actorId_createdAt_idx`(`actorId`, `createdAt`),
    INDEX `audit_logs_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `client_profiles` ADD CONSTRAINT `client_profiles_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `lawyer_profiles` ADD CONSTRAINT `lawyer_profiles_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `lawyer_profiles` ADD CONSTRAINT `lawyer_profiles_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `lawyer_specializations` ADD CONSTRAINT `lawyer_specializations_lawyerId_fkey` FOREIGN KEY (`lawyerId`) REFERENCES `lawyer_profiles`(`userId`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `lawyer_specializations` ADD CONSTRAINT `lawyer_specializations_specializationId_fkey` FOREIGN KEY (`specializationId`) REFERENCES `specializations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `verification_documents` ADD CONSTRAINT `verification_documents_lawyerId_fkey` FOREIGN KEY (`lawyerId`) REFERENCES `lawyer_profiles`(`userId`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `refresh_tokens` ADD CONSTRAINT `refresh_tokens_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `refresh_tokens` ADD CONSTRAINT `refresh_tokens_replacedById_fkey` FOREIGN KEY (`replacedById`) REFERENCES `refresh_tokens`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `consultations` ADD CONSTRAINT `consultations_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `client_profiles`(`userId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `consultations` ADD CONSTRAINT `consultations_lawyerId_fkey` FOREIGN KEY (`lawyerId`) REFERENCES `lawyer_profiles`(`userId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cases` ADD CONSTRAINT `cases_consultationId_fkey` FOREIGN KEY (`consultationId`) REFERENCES `consultations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cases` ADD CONSTRAINT `cases_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `client_profiles`(`userId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cases` ADD CONSTRAINT `cases_lawyerId_fkey` FOREIGN KEY (`lawyerId`) REFERENCES `lawyer_profiles`(`userId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `case_updates` ADD CONSTRAINT `case_updates_caseId_fkey` FOREIGN KEY (`caseId`) REFERENCES `cases`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `case_updates` ADD CONSTRAINT `case_updates_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `appointments` ADD CONSTRAINT `appointments_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `client_profiles`(`userId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `appointments` ADD CONSTRAINT `appointments_lawyerId_fkey` FOREIGN KEY (`lawyerId`) REFERENCES `lawyer_profiles`(`userId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `appointments` ADD CONSTRAINT `appointments_caseId_fkey` FOREIGN KEY (`caseId`) REFERENCES `cases`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `appointments` ADD CONSTRAINT `appointments_consultationId_fkey` FOREIGN KEY (`consultationId`) REFERENCES `consultations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `lawyer_availability` ADD CONSTRAINT `lawyer_availability_lawyerId_fkey` FOREIGN KEY (`lawyerId`) REFERENCES `lawyer_profiles`(`userId`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reviews` ADD CONSTRAINT `reviews_consultationId_fkey` FOREIGN KEY (`consultationId`) REFERENCES `consultations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reviews` ADD CONSTRAINT `reviews_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `client_profiles`(`userId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reviews` ADD CONSTRAINT `reviews_lawyerId_fkey` FOREIGN KEY (`lawyerId`) REFERENCES `lawyer_profiles`(`userId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `documents` ADD CONSTRAINT `documents_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `documents` ADD CONSTRAINT `documents_consultationId_fkey` FOREIGN KEY (`consultationId`) REFERENCES `consultations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `documents` ADD CONSTRAINT `documents_caseId_fkey` FOREIGN KEY (`caseId`) REFERENCES `cases`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `conversations` ADD CONSTRAINT `conversations_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `client_profiles`(`userId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `conversations` ADD CONSTRAINT `conversations_lawyerId_fkey` FOREIGN KEY (`lawyerId`) REFERENCES `lawyer_profiles`(`userId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `conversations` ADD CONSTRAINT `conversations_consultationId_fkey` FOREIGN KEY (`consultationId`) REFERENCES `consultations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `messages` ADD CONSTRAINT `messages_conversationId_fkey` FOREIGN KEY (`conversationId`) REFERENCES `conversations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `messages` ADD CONSTRAINT `messages_senderId_fkey` FOREIGN KEY (`senderId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `complaints` ADD CONSTRAINT `complaints_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `complaints` ADD CONSTRAINT `complaints_assignedAdminId_fkey` FOREIGN KEY (`assignedAdminId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `complaints` ADD CONSTRAINT `complaints_relatedConsultationId_fkey` FOREIGN KEY (`relatedConsultationId`) REFERENCES `consultations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `complaints` ADD CONSTRAINT `complaints_relatedPaymentId_fkey` FOREIGN KEY (`relatedPaymentId`) REFERENCES `payments`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `complaint_responses` ADD CONSTRAINT `complaint_responses_complaintId_fkey` FOREIGN KEY (`complaintId`) REFERENCES `complaints`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `complaint_responses` ADD CONSTRAINT `complaint_responses_adminId_fkey` FOREIGN KEY (`adminId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `faqs` ADD CONSTRAINT `faqs_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `contact_messages` ADD CONSTRAINT `contact_messages_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `contact_messages` ADD CONSTRAINT `contact_messages_handledById_fkey` FOREIGN KEY (`handledById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `client_profiles`(`userId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_lawyerId_fkey` FOREIGN KEY (`lawyerId`) REFERENCES `lawyer_profiles`(`userId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_consultationId_fkey` FOREIGN KEY (`consultationId`) REFERENCES `consultations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `escrow_transactions` ADD CONSTRAINT `escrow_transactions_lawyerId_fkey` FOREIGN KEY (`lawyerId`) REFERENCES `lawyer_profiles`(`userId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `escrow_transactions` ADD CONSTRAINT `escrow_transactions_paymentId_fkey` FOREIGN KEY (`paymentId`) REFERENCES `payments`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `escrow_transactions` ADD CONSTRAINT `escrow_transactions_payoutId_fkey` FOREIGN KEY (`payoutId`) REFERENCES `payouts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `escrow_transactions` ADD CONSTRAINT `escrow_transactions_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payouts` ADD CONSTRAINT `payouts_lawyerId_fkey` FOREIGN KEY (`lawyerId`) REFERENCES `lawyer_profiles`(`userId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_search_history` ADD CONSTRAINT `ai_search_history_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_document_analyses` ADD CONSTRAINT `ai_document_analyses_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_document_analyses` ADD CONSTRAINT `ai_document_analyses_documentId_fkey` FOREIGN KEY (`documentId`) REFERENCES `documents`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- CHECK constraints (added by hand: Prisma cannot express these).
-- Note: MySQL forbids CHECKs on FK columns with ON UPDATE CASCADE, so "PAYOUT rows need payoutId,
-- other rows need paymentId" is enforced in the escrow service instead.
-- ---------------------------------------------------------------------------
ALTER TABLE `reviews`             ADD CONSTRAINT `ck_reviews_rating`          CHECK (`rating` BETWEEN 1 AND 5);
ALTER TABLE `lawyer_profiles`     ADD CONSTRAINT `ck_lawyer_age`              CHECK (`age` BETWEEN 21 AND 80);
ALTER TABLE `lawyer_profiles`     ADD CONSTRAINT `ck_lawyer_fee`              CHECK (`consultationFee` IS NULL OR `consultationFee` > 0);
ALTER TABLE `lawyer_profiles`     ADD CONSTRAINT `ck_lawyer_rating`           CHECK (`ratingAvg` BETWEEN 0 AND 5 AND `ratingCount` >= 0);
ALTER TABLE `lawyer_availability` ADD CONSTRAINT `ck_availability_weekday`    CHECK (`weekday` BETWEEN 0 AND 6);
ALTER TABLE `lawyer_availability` ADD CONSTRAINT `ck_availability_range`      CHECK (`endTime` > `startTime`);
ALTER TABLE `appointments`        ADD CONSTRAINT `ck_appointments_range`      CHECK (`endsAt` > `startsAt`);
ALTER TABLE `payments`            ADD CONSTRAINT `ck_payments_amount`         CHECK (`amount` > 0);
ALTER TABLE `escrow_transactions` ADD CONSTRAINT `ck_escrow_amount`           CHECK (`amount` > 0);
ALTER TABLE `payouts`             ADD CONSTRAINT `ck_payouts_amount`          CHECK (`amount` > 0);
ALTER TABLE `cases`               ADD CONSTRAINT `ck_cases_closed`            CHECK (`status` <> 'CLOSED' OR `closedAt` IS NOT NULL);
