-- MySQL dump 10.13  Distrib 8.4.3, for Win64 (x86_64)
--
-- Host: 127.0.0.1    Database: law_pulse_v2
-- ------------------------------------------------------
-- Server version	8.4.3

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Current Database: `law_pulse_v2`
--

CREATE DATABASE /*!32312 IF NOT EXISTS*/ `law_pulse_v2` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci */ /*!80016 DEFAULT ENCRYPTION='N' */;

USE `law_pulse_v2`;

--
-- Table structure for table `_prisma_migrations`
--

DROP TABLE IF EXISTS `_prisma_migrations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `_prisma_migrations` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `checksum` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `finished_at` datetime(3) DEFAULT NULL,
  `migration_name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `logs` text COLLATE utf8mb4_unicode_ci,
  `rolled_back_at` datetime(3) DEFAULT NULL,
  `started_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `applied_steps_count` int unsigned NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `_prisma_migrations`
--

LOCK TABLES `_prisma_migrations` WRITE;
/*!40000 ALTER TABLE `_prisma_migrations` DISABLE KEYS */;
INSERT INTO `_prisma_migrations` VALUES ('9aa713e4-49bf-463b-ae38-109d63736bbe','376333d1e947057119426d6fc2b6aaa0801763d78213ae24cf692643c49bcbee','2026-11-28 22:55:20.839','20261128225512_notification_message_type',NULL,NULL,'2026-11-28 22:55:20.814',1),('9cf1c036-d18d-418e-bc97-b461cb0d02f8','9f3804ed178b907e078830796dbf31bd6b3f39612efd9d3386ff64beb8fa5dd7','2026-11-28 05:01:00.299','20261128050054_review_reply_report',NULL,NULL,'2026-11-28 05:01:00.216',1),('9d7ab207-f805-404f-8ae1-ffadb092d73c','87a5fb181c2f1609d9c57fbe8de812e6d9ca0de695eb17af4de2556388ef4157','2026-11-28 04:39:47.741','20261128043939_consultation_subject',NULL,NULL,'2026-11-28 04:39:47.586',1),('e20f6822-2855-462f-8002-b8d50371ef55','12865755161a577ba004157bc46d29d0a873973eac822fb2d126b85e9a531035','2026-11-23 00:46:19.640','20261123004507_init',NULL,NULL,'2026-11-23 00:46:08.312',1),('fa31f511-18cd-4df3-931c-49674093ffb9','c94ce80b224a016cbbba3b6543d7a2e9fdae2138af96ee066ed35ddb7f5c89be','2026-11-23 00:59:04.062','20261123005858_user_full_name',NULL,NULL,'2026-11-23 00:59:02.531',1);
/*!40000 ALTER TABLE `_prisma_migrations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `ai_document_analyses`
--

DROP TABLE IF EXISTS `ai_document_analyses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ai_document_analyses` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `documentId` int DEFAULT NULL,
  `inputSha256` char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `inputChars` int NOT NULL,
  `entities` json DEFAULT NULL,
  `provider` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `latencyMs` int DEFAULT NULL,
  `status` enum('SUCCEEDED','FAILED') COLLATE utf8mb4_unicode_ci NOT NULL,
  `errorCode` varchar(60) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `ai_document_analyses_userId_createdAt_idx` (`userId`,`createdAt`),
  KEY `ai_document_analyses_documentId_idx` (`documentId`),
  KEY `ai_document_analyses_createdAt_idx` (`createdAt`),
  CONSTRAINT `ai_document_analyses_documentId_fkey` FOREIGN KEY (`documentId`) REFERENCES `documents` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ai_document_analyses_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `ai_document_analyses`
--

LOCK TABLES `ai_document_analyses` WRITE;
/*!40000 ALTER TABLE `ai_document_analyses` DISABLE KEYS */;
/*!40000 ALTER TABLE `ai_document_analyses` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `ai_search_history`
--

DROP TABLE IF EXISTS `ai_search_history`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ai_search_history` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `query` varchar(1000) COLLATE utf8mb4_unicode_ci NOT NULL,
  `resultCount` int NOT NULL DEFAULT '0',
  `results` json DEFAULT NULL,
  `provider` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `latencyMs` int DEFAULT NULL,
  `status` enum('SUCCEEDED','FAILED') COLLATE utf8mb4_unicode_ci NOT NULL,
  `errorCode` varchar(60) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `ai_search_history_userId_createdAt_idx` (`userId`,`createdAt`),
  KEY `ai_search_history_createdAt_idx` (`createdAt`),
  CONSTRAINT `ai_search_history_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `ai_search_history`
--

LOCK TABLES `ai_search_history` WRITE;
/*!40000 ALTER TABLE `ai_search_history` DISABLE KEYS */;
INSERT INTO `ai_search_history` VALUES (3,125,'text',0,'[]','demo',0,'SUCCEEDED',NULL,'2026-11-23 18:14:56.470');
/*!40000 ALTER TABLE `ai_search_history` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `appointments`
--

DROP TABLE IF EXISTS `appointments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `appointments` (
  `id` int NOT NULL AUTO_INCREMENT,
  `clientId` int NOT NULL,
  `lawyerId` int NOT NULL,
  `caseId` int DEFAULT NULL,
  `consultationId` int DEFAULT NULL,
  `label` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `startsAt` datetime(3) NOT NULL,
  `endsAt` datetime(3) NOT NULL,
  `mode` enum('ONLINE','IN_PERSON','BOTH') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ONLINE',
  `status` enum('SCHEDULED','COMPLETED','CANCELLED','NO_SHOW') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'SCHEDULED',
  `cancelReason` varchar(300) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `appointments_lawyerId_startsAt_idx` (`lawyerId`,`startsAt`),
  KEY `appointments_clientId_startsAt_idx` (`clientId`,`startsAt`),
  KEY `appointments_caseId_idx` (`caseId`),
  KEY `appointments_consultationId_idx` (`consultationId`),
  CONSTRAINT `appointments_caseId_fkey` FOREIGN KEY (`caseId`) REFERENCES `cases` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `appointments_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `client_profiles` (`userId`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `appointments_consultationId_fkey` FOREIGN KEY (`consultationId`) REFERENCES `consultations` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `appointments_lawyerId_fkey` FOREIGN KEY (`lawyerId`) REFERENCES `lawyer_profiles` (`userId`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `ck_appointments_range` CHECK ((`endsAt` > `startsAt`))
) ENGINE=InnoDB AUTO_INCREMENT=31 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `appointments`
--

LOCK TABLES `appointments` WRITE;
/*!40000 ALTER TABLE `appointments` DISABLE KEYS */;
INSERT INTO `appointments` VALUES (26,125,129,18,56,'Contract dispute update','2026-11-23 13:00:00.000','2026-11-23 13:45:00.000','ONLINE','SCHEDULED',NULL,'2026-11-23 18:11:21.816','2026-11-23 18:11:21.816'),(27,125,129,18,NULL,'Contract dispute - client meeting','2026-11-24 08:00:00.000','2026-11-24 09:00:00.000','ONLINE','SCHEDULED',NULL,'2026-11-23 18:11:21.816','2026-11-23 18:11:21.816'),(28,126,129,NULL,57,'Lease review','2026-11-11 11:00:00.000','2026-11-11 12:00:00.000','ONLINE','COMPLETED',NULL,'2026-11-23 18:11:21.816','2026-11-23 18:11:21.816'),(29,125,130,20,60,'Shareholder agreement for a new startup','2026-11-30 08:00:00.000','2026-11-30 09:00:00.000','ONLINE','SCHEDULED',NULL,'2026-11-28 04:52:15.670','2026-11-28 04:52:15.670');
/*!40000 ALTER TABLE `appointments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `audit_logs`
--

DROP TABLE IF EXISTS `audit_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `audit_logs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `actorId` int DEFAULT NULL,
  `action` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `entityType` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `entityId` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `before` json DEFAULT NULL,
  `after` json DEFAULT NULL,
  `ip` varchar(45) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `requestId` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `audit_logs_entityType_entityId_idx` (`entityType`,`entityId`),
  KEY `audit_logs_actorId_createdAt_idx` (`actorId`,`createdAt`),
  KEY `audit_logs_createdAt_idx` (`createdAt`),
  CONSTRAINT `audit_logs_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=32 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `audit_logs`
--

LOCK TABLES `audit_logs` WRITE;
/*!40000 ALTER TABLE `audit_logs` DISABLE KEYS */;
INSERT INTO `audit_logs` VALUES (20,124,'lawyer.approve','LawyerProfile','129','{\"verificationStatus\": \"PENDING\"}','{\"verificationStatus\": \"APPROVED\"}',NULL,NULL,'2026-11-04 08:00:00.000'),(21,125,'consultation.create','Consultation','60','null','{\"status\": \"PENDING\", \"lawyerId\": 130}','::1','53b54f9b-d546-48fc-bf15-0bc599f48072','2026-11-28 04:51:29.356'),(22,130,'consultation.accept','Consultation','60','{\"status\": \"PENDING\"}','{\"status\": \"ACCEPTED\"}','::1','ebdba16f-c6fa-447b-be51-0542e3174f0a','2026-11-28 04:52:15.667'),(23,124,'specialization.create','Specialization','65','null','{\"name\": \"Tax Law Test\", \"slug\": \"tax-law-test\"}','::1','f2f71395-1b4f-40c6-8881-2e0b4428ca94','2026-11-28 05:06:36.747'),(24,124,'specialization.delete','Specialization','65','{\"name\": \"Tax Law Test\", \"slug\": \"tax-law-test\"}','null','::1','88a4872d-9510-4d11-8d7d-6e1bf6780b82','2026-11-28 05:06:52.589'),(25,124,'lawyer.verification.approve','LawyerProfile','136','{\"verificationStatus\": \"PENDING\"}','{\"verificationStatus\": \"APPROVED\"}','::1','eadd08dd-6a9c-4e9d-a0db-1b57802e0e47','2026-11-28 05:53:36.803'),(26,124,'lawyer.verification.approve','LawyerProfile','138','{\"verificationStatus\": \"PENDING\"}','{\"verificationStatus\": \"APPROVED\"}','::1','8dc9bf0e-5e55-4285-8cac-9a3ae3dd89ea','2026-11-28 05:53:41.456'),(27,124,'lawyer.verification.approve','LawyerProfile','137','{\"verificationStatus\": \"PENDING\"}','{\"verificationStatus\": \"APPROVED\"}','::1','17148ecc-ceaa-4ce6-a8dd-102ab8552e16','2026-11-28 05:53:49.894'),(30,124,'specialization.create','Specialization','66','null','{\"name\": \"moamen\", \"slug\": \"moamen\"}','::1','288d9765-b9c9-422a-a24a-8ed8de86b640','2026-11-28 06:34:49.923'),(31,124,'specialization.delete','Specialization','66','{\"name\": \"moamen\", \"slug\": \"moamen\"}','null','::1','74e14bfd-10de-4225-8b51-70c89c94e48d','2026-11-28 06:34:58.942');
/*!40000 ALTER TABLE `audit_logs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `case_updates`
--

DROP TABLE IF EXISTS `case_updates`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `case_updates` (
  `id` int NOT NULL AUTO_INCREMENT,
  `caseId` int NOT NULL,
  `authorId` int NOT NULL,
  `note` varchar(1000) COLLATE utf8mb4_unicode_ci NOT NULL,
  `visibleToClient` tinyint(1) NOT NULL DEFAULT '1',
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `case_updates_caseId_createdAt_idx` (`caseId`,`createdAt`),
  KEY `case_updates_authorId_idx` (`authorId`),
  CONSTRAINT `case_updates_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `case_updates_caseId_fkey` FOREIGN KEY (`caseId`) REFERENCES `cases` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=18 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `case_updates`
--

LOCK TABLES `case_updates` WRITE;
/*!40000 ALTER TABLE `case_updates` DISABLE KEYS */;
INSERT INTO `case_updates` VALUES (16,18,129,'Reviewed the supply agreement; clause 7.2 allows termination for late delivery.',1,'2026-11-20 08:00:00.000'),(17,18,129,'Drafted the legal notice to the supplier.',1,'2026-11-22 08:00:00.000');
/*!40000 ALTER TABLE `case_updates` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `cases`
--

DROP TABLE IF EXISTS `cases`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `cases` (
  `id` int NOT NULL AUTO_INCREMENT,
  `consultationId` int DEFAULT NULL,
  `clientId` int NOT NULL,
  `lawyerId` int NOT NULL,
  `title` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('OPEN','IN_PROGRESS','UNDER_REVIEW','CLOSED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'OPEN',
  `nextAction` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `dueDate` date DEFAULT NULL,
  `closedAt` datetime(3) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `cases_consultationId_key` (`consultationId`),
  KEY `cases_lawyerId_status_updatedAt_idx` (`lawyerId`,`status`,`updatedAt`),
  KEY `cases_clientId_updatedAt_idx` (`clientId`,`updatedAt`),
  CONSTRAINT `cases_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `client_profiles` (`userId`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `cases_consultationId_fkey` FOREIGN KEY (`consultationId`) REFERENCES `consultations` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `cases_lawyerId_fkey` FOREIGN KEY (`lawyerId`) REFERENCES `lawyer_profiles` (`userId`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `ck_cases_closed` CHECK (((`status` <> _utf8mb4'CLOSED') or (`closedAt` is not null)))
) ENGINE=InnoDB AUTO_INCREMENT=22 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `cases`
--

LOCK TABLES `cases` WRITE;
/*!40000 ALTER TABLE `cases` DISABLE KEYS */;
INSERT INTO `cases` VALUES (18,56,125,129,'Contract dispute','IN_PROGRESS','Client meeting','2026-11-24',NULL,'2026-11-18 08:00:00.000','2026-11-23 18:11:21.790'),(19,57,126,129,'Lease agreement','CLOSED','Closed',NULL,'2026-11-13 08:00:00.000','2026-11-10 08:00:00.000','2026-11-23 18:11:21.804'),(20,60,125,130,'Shareholder agreement for a new startup','IN_PROGRESS','Consultation','2026-11-30',NULL,'2026-11-28 04:52:15.669','2026-11-28 04:52:15.669');
/*!40000 ALTER TABLE `cases` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `client_profiles`
--

DROP TABLE IF EXISTS `client_profiles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `client_profiles` (
  `userId` int NOT NULL,
  `city` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`userId`),
  CONSTRAINT `client_profiles_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `client_profiles`
--

LOCK TABLES `client_profiles` WRITE;
/*!40000 ALTER TABLE `client_profiles` DISABLE KEYS */;
INSERT INTO `client_profiles` VALUES (125,'Cairo','2026-11-23 18:11:21.575','2026-11-23 18:11:21.575'),(126,'Cairo','2026-11-23 18:11:21.587','2026-11-23 18:11:21.587'),(127,'Cairo','2026-11-23 18:11:21.627','2026-11-23 18:11:21.627'),(128,'Cairo','2026-11-23 18:11:21.642','2026-11-23 18:11:21.642');
/*!40000 ALTER TABLE `client_profiles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `complaint_responses`
--

DROP TABLE IF EXISTS `complaint_responses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `complaint_responses` (
  `id` int NOT NULL AUTO_INCREMENT,
  `complaintId` int NOT NULL,
  `adminId` int NOT NULL,
  `message` varchar(2000) COLLATE utf8mb4_unicode_ci NOT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `complaint_responses_complaintId_createdAt_idx` (`complaintId`,`createdAt`),
  KEY `complaint_responses_adminId_idx` (`adminId`),
  CONSTRAINT `complaint_responses_adminId_fkey` FOREIGN KEY (`adminId`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `complaint_responses_complaintId_fkey` FOREIGN KEY (`complaintId`) REFERENCES `complaints` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `complaint_responses`
--

LOCK TABLES `complaint_responses` WRITE;
/*!40000 ALTER TABLE `complaint_responses` DISABLE KEYS */;
/*!40000 ALTER TABLE `complaint_responses` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `complaints`
--

DROP TABLE IF EXISTS `complaints`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `complaints` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ref` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `userId` int NOT NULL,
  `subject` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `category` enum('PLATFORM_ISSUE','CONSULTATION','PAYMENT_ESCROW','LAWYER_SERVICE','SUGGESTION') COLLATE utf8mb4_unicode_ci NOT NULL,
  `details` varchar(2000) COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('OPEN','IN_REVIEW','RESOLVED','REJECTED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'OPEN',
  `handlerTeam` enum('SUPPORT','TECH','PAYMENTS','LEGAL_REVIEW') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `assignedAdminId` int DEFAULT NULL,
  `relatedConsultationId` int DEFAULT NULL,
  `relatedPaymentId` int DEFAULT NULL,
  `resolvedAt` datetime(3) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `complaints_ref_key` (`ref`),
  KEY `complaints_userId_createdAt_idx` (`userId`,`createdAt`),
  KEY `complaints_status_createdAt_idx` (`status`,`createdAt`),
  KEY `complaints_assignedAdminId_idx` (`assignedAdminId`),
  KEY `complaints_relatedConsultationId_idx` (`relatedConsultationId`),
  KEY `complaints_relatedPaymentId_idx` (`relatedPaymentId`),
  CONSTRAINT `complaints_assignedAdminId_fkey` FOREIGN KEY (`assignedAdminId`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `complaints_relatedConsultationId_fkey` FOREIGN KEY (`relatedConsultationId`) REFERENCES `consultations` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `complaints_relatedPaymentId_fkey` FOREIGN KEY (`relatedPaymentId`) REFERENCES `payments` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `complaints_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=27 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `complaints`
--

LOCK TABLES `complaints` WRITE;
/*!40000 ALTER TABLE `complaints` DISABLE KEYS */;
INSERT INTO `complaints` VALUES (24,'#LP-CMP-1024',128,'App crash on upload','PLATFORM_ISSUE','The page closed while I was uploading a PDF document.','RESOLVED','TECH',NULL,NULL,NULL,'2026-11-16 08:00:00.000','2026-11-14 08:00:00.000','2026-11-23 18:11:21.871'),(25,'#LP-CMP-1025',125,'Consultation scheduling issue','CONSULTATION','The consultation time changed without any notice to me.','IN_REVIEW','SUPPORT',NULL,NULL,NULL,NULL,'2026-11-20 08:00:00.000','2026-11-23 18:11:21.879'),(26,'#LP-CMP-1026',126,'Question about held payment','PAYMENT_ESCROW','I would like to know when the held amount for my case is released.','OPEN',NULL,NULL,NULL,26,NULL,'2026-11-21 08:00:00.000','2026-11-23 18:11:21.885');
/*!40000 ALTER TABLE `complaints` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `consultations`
--

DROP TABLE IF EXISTS `consultations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `consultations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `clientId` int NOT NULL,
  `lawyerId` int NOT NULL,
  `issueType` enum('CRIMINAL','FAMILY','BUSINESS','CONTRACT_REVIEW') COLLATE utf8mb4_unicode_ci NOT NULL,
  `requestedStart` datetime(3) NOT NULL,
  `mode` enum('ONLINE','IN_PERSON','BOTH') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ONLINE',
  `description` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('PENDING','ACCEPTED','REJECTED','CANCELLED','COMPLETED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `responseNote` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `respondedAt` datetime(3) DEFAULT NULL,
  `cancelReason` varchar(300) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cancelledAt` datetime(3) DEFAULT NULL,
  `completedAt` datetime(3) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  `subject` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `consultations_clientId_createdAt_idx` (`clientId`,`createdAt`),
  KEY `consultations_lawyerId_status_requestedStart_idx` (`lawyerId`,`status`,`requestedStart`),
  CONSTRAINT `consultations_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `client_profiles` (`userId`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `consultations_lawyerId_fkey` FOREIGN KEY (`lawyerId`) REFERENCES `lawyer_profiles` (`userId`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=62 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `consultations`
--

LOCK TABLES `consultations` WRITE;
/*!40000 ALTER TABLE `consultations` DISABLE KEYS */;
INSERT INTO `consultations` VALUES (53,125,129,'CRIMINAL','2026-11-26 08:30:00.000','ONLINE','Need advice on a criminal complaint filed against me by a former partner.','PENDING',NULL,NULL,NULL,NULL,NULL,'2026-11-22 08:00:00.000','2026-11-23 18:11:21.772',NULL),(54,128,129,'BUSINESS','2026-11-25 10:00:00.000','ONLINE','Employment dispute follow-up with my former employer about unpaid bonuses.','PENDING',NULL,NULL,NULL,NULL,NULL,'2026-11-22 08:00:00.000','2026-11-23 18:11:21.777',NULL),(55,126,129,'BUSINESS','2026-11-28 09:00:00.000','ONLINE','Company incorporation consultation for a new technology startup.','PENDING',NULL,NULL,NULL,NULL,NULL,'2026-11-23 06:00:00.000','2026-11-23 18:11:21.782',NULL),(56,125,129,'CONTRACT_REVIEW','2026-11-19 08:00:00.000','ONLINE','Supplier failed to deliver on time; want to terminate the supply agreement.','ACCEPTED',NULL,'2026-11-18 08:00:00.000',NULL,NULL,NULL,'2026-11-17 08:00:00.000','2026-11-23 18:11:21.786',NULL),(57,126,129,'CONTRACT_REVIEW','2026-11-11 11:00:00.000','ONLINE','Review of a lease agreement before signing it with the landlord.','COMPLETED',NULL,'2026-11-10 08:00:00.000',NULL,NULL,'2026-11-11 12:00:00.000','2026-11-09 08:00:00.000','2026-11-23 18:11:21.799',NULL),(58,125,129,'BUSINESS','2026-11-03 09:00:00.000','ONLINE','Questions about registering a sole proprietorship and the tax card.','COMPLETED',NULL,'2026-11-02 08:00:00.000',NULL,NULL,'2026-11-03 10:00:00.000','2026-11-01 08:00:00.000','2026-11-23 18:11:21.808',NULL),(59,128,131,'FAMILY','2026-11-21 08:00:00.000','ONLINE','Wanted advice about a custody arrangement but resolved it privately.','CANCELLED',NULL,NULL,'Resolved without a lawyer.','2026-11-20 08:00:00.000',NULL,'2026-11-19 08:00:00.000','2026-11-23 18:11:21.811',NULL),(60,125,130,'BUSINESS','2026-11-30 08:00:00.000','ONLINE','We are three founders and need a shareholder agreement covering vesting and exits.','ACCEPTED',NULL,'2026-11-28 04:52:15.663',NULL,NULL,NULL,'2026-11-28 04:51:29.349','2026-11-28 04:52:15.665','Shareholder agreement for a new startup');
/*!40000 ALTER TABLE `consultations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `contact_messages`
--

DROP TABLE IF EXISTS `contact_messages`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `contact_messages` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int DEFAULT NULL,
  `fullName` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL,
  `message` varchar(2000) COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('NEW','READ','ANSWERED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'NEW',
  `handledById` int DEFAULT NULL,
  `handledAt` datetime(3) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `contact_messages_status_createdAt_idx` (`status`,`createdAt`),
  KEY `contact_messages_userId_idx` (`userId`),
  KEY `contact_messages_handledById_idx` (`handledById`),
  CONSTRAINT `contact_messages_handledById_fkey` FOREIGN KEY (`handledById`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `contact_messages_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `contact_messages`
--

LOCK TABLES `contact_messages` WRITE;
/*!40000 ALTER TABLE `contact_messages` DISABLE KEYS */;
INSERT INTO `contact_messages` VALUES (10,NULL,'Visitor Example','visitor@example.com','Do you offer consultations in English?','NEW',NULL,NULL,'2026-11-23 18:11:21.897','2026-11-23 18:11:21.897');
/*!40000 ALTER TABLE `contact_messages` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `conversations`
--

DROP TABLE IF EXISTS `conversations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `conversations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `clientId` int NOT NULL,
  `lawyerId` int NOT NULL,
  `consultationId` int DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `conversations_clientId_lawyerId_consultationId_key` (`clientId`,`lawyerId`,`consultationId`),
  KEY `conversations_lawyerId_idx` (`lawyerId`),
  KEY `conversations_consultationId_fkey` (`consultationId`),
  CONSTRAINT `conversations_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `client_profiles` (`userId`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `conversations_consultationId_fkey` FOREIGN KEY (`consultationId`) REFERENCES `consultations` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `conversations_lawyerId_fkey` FOREIGN KEY (`lawyerId`) REFERENCES `lawyer_profiles` (`userId`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `conversations`
--

LOCK TABLES `conversations` WRITE;
/*!40000 ALTER TABLE `conversations` DISABLE KEYS */;
INSERT INTO `conversations` VALUES (3,125,129,56,'2026-11-27 23:51:56.659','2026-11-28 23:06:39.152'),(4,126,129,57,'2026-11-28 00:36:49.106','2026-11-28 00:36:49.106'),(6,125,130,60,'2026-11-28 22:59:07.096','2026-11-28 22:59:21.044');
/*!40000 ALTER TABLE `conversations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `documents`
--

DROP TABLE IF EXISTS `documents`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `documents` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ownerId` int NOT NULL,
  `consultationId` int DEFAULT NULL,
  `caseId` int DEFAULT NULL,
  `originalName` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `storageKey` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `mimeType` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `sizeBytes` int unsigned NOT NULL,
  `sha256` char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `deletedAt` datetime(3) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `documents_storageKey_key` (`storageKey`),
  KEY `documents_ownerId_createdAt_idx` (`ownerId`,`createdAt`),
  KEY `documents_consultationId_idx` (`consultationId`),
  KEY `documents_caseId_idx` (`caseId`),
  CONSTRAINT `documents_caseId_fkey` FOREIGN KEY (`caseId`) REFERENCES `cases` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `documents_consultationId_fkey` FOREIGN KEY (`consultationId`) REFERENCES `consultations` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `documents_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `documents`
--

LOCK TABLES `documents` WRITE;
/*!40000 ALTER TABLE `documents` DISABLE KEYS */;
INSERT INTO `documents` VALUES (2,125,60,NULL,'cap-table.pdf',NULL,'documents/b8cf31baa837b5961b261c6733f36a96.pdf','application/pdf',77,'56c2ac043c28d3543275a6f50b593a6beb0b6888ed8159ac02e3e7f4a32ccb26',NULL,'2026-11-28 04:51:29.377');
/*!40000 ALTER TABLE `documents` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `escrow_transactions`
--

DROP TABLE IF EXISTS `escrow_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `escrow_transactions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `lawyerId` int NOT NULL,
  `paymentId` int DEFAULT NULL,
  `payoutId` int DEFAULT NULL,
  `type` enum('HOLD','RELEASE','REFUND','PAYOUT') COLLATE utf8mb4_unicode_ci NOT NULL,
  `amount` decimal(12,2) NOT NULL,
  `currency` char(3) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'EGP',
  `createdById` int DEFAULT NULL,
  `note` varchar(300) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `escrow_transactions_paymentId_type_key` (`paymentId`,`type`),
  KEY `escrow_transactions_lawyerId_type_idx` (`lawyerId`,`type`),
  KEY `escrow_transactions_payoutId_idx` (`payoutId`),
  KEY `escrow_transactions_createdById_idx` (`createdById`),
  CONSTRAINT `escrow_transactions_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `escrow_transactions_lawyerId_fkey` FOREIGN KEY (`lawyerId`) REFERENCES `lawyer_profiles` (`userId`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `escrow_transactions_paymentId_fkey` FOREIGN KEY (`paymentId`) REFERENCES `payments` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `escrow_transactions_payoutId_fkey` FOREIGN KEY (`payoutId`) REFERENCES `payouts` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `ck_escrow_amount` CHECK ((`amount` > 0))
) ENGINE=InnoDB AUTO_INCREMENT=46 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `escrow_transactions`
--

LOCK TABLES `escrow_transactions` WRITE;
/*!40000 ALTER TABLE `escrow_transactions` DISABLE KEYS */;
INSERT INTO `escrow_transactions` VALUES (41,129,24,NULL,'HOLD',750.00,'EGP',NULL,'Seed data','2026-11-23 18:11:21.843'),(42,129,24,NULL,'RELEASE',750.00,'EGP',124,'Seed data','2026-11-23 18:11:21.848'),(43,129,25,NULL,'HOLD',750.00,'EGP',NULL,'Seed data','2026-11-23 18:11:21.855'),(44,129,25,NULL,'RELEASE',750.00,'EGP',124,'Seed data','2026-11-23 18:11:21.858'),(45,129,26,NULL,'HOLD',750.00,'EGP',NULL,'Seed data','2026-11-23 18:11:21.864');
/*!40000 ALTER TABLE `escrow_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `faqs`
--

DROP TABLE IF EXISTS `faqs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `faqs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `question` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `answer` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `category` varchar(60) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sortOrder` int NOT NULL DEFAULT '0',
  `isPublished` tinyint(1) NOT NULL DEFAULT '1',
  `createdById` int DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `faqs_isPublished_sortOrder_idx` (`isPublished`,`sortOrder`),
  KEY `faqs_createdById_idx` (`createdById`),
  CONSTRAINT `faqs_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=49 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `faqs`
--

LOCK TABLES `faqs` WRITE;
/*!40000 ALTER TABLE `faqs` DISABLE KEYS */;
INSERT INTO `faqs` VALUES (43,'How can I book a lawyer?','Open Find Lawyer, choose a lawyer and submit a consultation request with your preferred date and basic case details.',NULL,1,1,124,'2026-11-23 18:11:21.892','2026-11-23 18:11:21.892'),(44,'How does escrow work?','Payment is held securely while the legal service is in progress and becomes available for release after the service reaches the required completion stage.',NULL,2,1,124,'2026-11-23 18:11:21.892','2026-11-23 18:11:21.892'),(45,'Can I follow my request status?','Yes. The Client Dashboard shows active requests, appointment information and recent activity.',NULL,3,1,124,'2026-11-23 18:11:21.892','2026-11-23 18:11:21.892'),(46,'Where do I communicate with my lawyer?','Use the Chat page to keep case-related messages together with the relevant lawyer.',NULL,4,1,124,'2026-11-23 18:11:21.892','2026-11-23 18:11:21.892'),(47,'Can I share documents?','The dashboard includes a document area for files connected to your legal request.',NULL,5,1,124,'2026-11-23 18:11:21.892','2026-11-23 18:11:21.892'),(48,'What should I include in a complaint?','Add a clear subject, the relevant service or request, and enough detail for the support team to understand the issue.',NULL,6,1,124,'2026-11-23 18:11:21.892','2026-11-23 18:11:21.892');
/*!40000 ALTER TABLE `faqs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `lawyer_availability`
--

DROP TABLE IF EXISTS `lawyer_availability`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `lawyer_availability` (
  `id` int NOT NULL AUTO_INCREMENT,
  `lawyerId` int NOT NULL,
  `weekday` tinyint unsigned NOT NULL,
  `startTime` time NOT NULL,
  `endTime` time NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `lawyer_availability_lawyerId_weekday_startTime_key` (`lawyerId`,`weekday`,`startTime`),
  CONSTRAINT `lawyer_availability_lawyerId_fkey` FOREIGN KEY (`lawyerId`) REFERENCES `lawyer_profiles` (`userId`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ck_availability_range` CHECK ((`endTime` > `startTime`)),
  CONSTRAINT `ck_availability_weekday` CHECK ((`weekday` between 0 and 6))
) ENGINE=InnoDB AUTO_INCREMENT=362 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `lawyer_availability`
--

LOCK TABLES `lawyer_availability` WRITE;
/*!40000 ALTER TABLE `lawyer_availability` DISABLE KEYS */;
INSERT INTO `lawyer_availability` VALUES (252,129,0,'10:00:00','16:00:00'),(253,129,1,'09:00:00','15:00:00'),(254,129,2,'11:00:00','17:00:00'),(255,129,3,'10:00:00','16:00:00'),(256,129,4,'09:00:00','14:00:00'),(257,130,0,'10:00:00','16:00:00'),(258,130,1,'09:00:00','15:00:00'),(259,130,2,'11:00:00','17:00:00'),(260,130,3,'10:00:00','16:00:00'),(261,130,4,'09:00:00','14:00:00'),(262,131,0,'10:00:00','16:00:00'),(263,131,1,'09:00:00','15:00:00'),(264,131,2,'11:00:00','17:00:00'),(265,131,3,'10:00:00','16:00:00'),(266,131,4,'09:00:00','14:00:00'),(267,132,0,'10:00:00','16:00:00'),(268,132,1,'09:00:00','15:00:00'),(269,132,2,'11:00:00','17:00:00'),(270,132,3,'10:00:00','16:00:00'),(271,132,4,'09:00:00','14:00:00'),(272,133,0,'10:00:00','16:00:00'),(273,133,1,'09:00:00','15:00:00'),(274,133,2,'11:00:00','17:00:00'),(275,133,3,'10:00:00','16:00:00'),(276,133,4,'09:00:00','14:00:00'),(277,134,0,'10:00:00','16:00:00'),(278,134,1,'09:00:00','15:00:00'),(279,134,2,'11:00:00','17:00:00'),(280,134,3,'10:00:00','16:00:00'),(281,134,4,'09:00:00','14:00:00'),(282,135,0,'10:00:00','16:00:00'),(283,135,1,'09:00:00','15:00:00'),(284,135,2,'11:00:00','17:00:00'),(285,135,3,'10:00:00','16:00:00'),(286,135,4,'09:00:00','14:00:00'),(287,144,0,'10:00:00','16:00:00'),(288,144,1,'09:00:00','15:00:00'),(289,144,2,'11:00:00','17:00:00'),(290,144,3,'10:00:00','16:00:00'),(291,144,4,'09:00:00','14:00:00'),(292,145,0,'10:00:00','16:00:00'),(293,145,1,'09:00:00','15:00:00'),(294,145,2,'11:00:00','17:00:00'),(295,145,3,'10:00:00','16:00:00'),(296,145,4,'09:00:00','14:00:00'),(297,146,0,'10:00:00','16:00:00'),(298,146,1,'09:00:00','15:00:00'),(299,146,2,'11:00:00','17:00:00'),(300,146,3,'10:00:00','16:00:00'),(301,146,4,'09:00:00','14:00:00'),(302,147,0,'10:00:00','16:00:00'),(303,147,1,'09:00:00','15:00:00'),(304,147,2,'11:00:00','17:00:00'),(305,147,3,'10:00:00','16:00:00'),(306,147,4,'09:00:00','14:00:00'),(307,148,0,'10:00:00','16:00:00'),(308,148,1,'09:00:00','15:00:00'),(309,148,2,'11:00:00','17:00:00'),(310,148,3,'10:00:00','16:00:00'),(311,148,4,'09:00:00','14:00:00'),(312,149,0,'10:00:00','16:00:00'),(313,149,1,'09:00:00','15:00:00'),(314,149,2,'11:00:00','17:00:00'),(315,149,3,'10:00:00','16:00:00'),(316,149,4,'09:00:00','14:00:00'),(317,150,0,'10:00:00','16:00:00'),(318,150,1,'09:00:00','15:00:00'),(319,150,2,'11:00:00','17:00:00'),(320,150,3,'10:00:00','16:00:00'),(321,150,4,'09:00:00','14:00:00'),(322,151,0,'10:00:00','16:00:00'),(323,151,1,'09:00:00','15:00:00'),(324,151,2,'11:00:00','17:00:00'),(325,151,3,'10:00:00','16:00:00'),(326,151,4,'09:00:00','14:00:00'),(327,152,0,'10:00:00','16:00:00'),(328,152,1,'09:00:00','15:00:00'),(329,152,2,'11:00:00','17:00:00'),(330,152,3,'10:00:00','16:00:00'),(331,152,4,'09:00:00','14:00:00'),(332,153,0,'10:00:00','16:00:00'),(333,153,1,'09:00:00','15:00:00'),(334,153,2,'11:00:00','17:00:00'),(335,153,3,'10:00:00','16:00:00'),(336,153,4,'09:00:00','14:00:00'),(337,154,0,'10:00:00','16:00:00'),(338,154,1,'09:00:00','15:00:00'),(339,154,2,'11:00:00','17:00:00'),(340,154,3,'10:00:00','16:00:00'),(341,154,4,'09:00:00','14:00:00'),(342,155,0,'10:00:00','16:00:00'),(343,155,1,'09:00:00','15:00:00'),(344,155,2,'11:00:00','17:00:00'),(345,155,3,'10:00:00','16:00:00'),(346,155,4,'09:00:00','14:00:00'),(347,156,0,'10:00:00','16:00:00'),(348,156,1,'09:00:00','15:00:00'),(349,156,2,'11:00:00','17:00:00'),(350,156,3,'10:00:00','16:00:00'),(351,156,4,'09:00:00','14:00:00'),(352,157,0,'10:00:00','16:00:00'),(353,157,1,'09:00:00','15:00:00'),(354,157,2,'11:00:00','17:00:00'),(355,157,3,'10:00:00','16:00:00'),(356,157,4,'09:00:00','14:00:00'),(357,158,0,'10:00:00','16:00:00'),(358,158,1,'09:00:00','15:00:00'),(359,158,2,'11:00:00','17:00:00'),(360,158,3,'10:00:00','16:00:00'),(361,158,4,'09:00:00','14:00:00');
/*!40000 ALTER TABLE `lawyer_availability` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `lawyer_profiles`
--

DROP TABLE IF EXISTS `lawyer_profiles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `lawyer_profiles` (
  `userId` int NOT NULL,
  `barEmail` varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL,
  `age` tinyint unsigned NOT NULL,
  `title` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bio` text COLLATE utf8mb4_unicode_ci,
  `languages` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Arabic, English',
  `yearsExperience` tinyint unsigned DEFAULT NULL,
  `location` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Egypt',
  `consultationMode` enum('ONLINE','IN_PERSON','BOTH') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'BOTH',
  `consultationFee` decimal(12,2) DEFAULT NULL,
  `currency` char(3) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'EGP',
  `responseTime` varchar(60) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `photoKey` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `verificationStatus` enum('DRAFT','PENDING','APPROVED','REJECTED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'DRAFT',
  `rejectionReason` varchar(300) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `submittedAt` datetime(3) DEFAULT NULL,
  `reviewedById` int DEFAULT NULL,
  `reviewedAt` datetime(3) DEFAULT NULL,
  `ratingAvg` decimal(3,2) NOT NULL DEFAULT '0.00',
  `ratingCount` int NOT NULL DEFAULT '0',
  `isPremium` tinyint(1) NOT NULL DEFAULT '0',
  `premiumUntil` datetime(3) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`userId`),
  UNIQUE KEY `lawyer_profiles_barEmail_key` (`barEmail`),
  KEY `lawyer_profiles_verificationStatus_ratingAvg_idx` (`verificationStatus`,`ratingAvg`),
  KEY `lawyer_profiles_reviewedById_idx` (`reviewedById`),
  FULLTEXT KEY `lawyer_profiles_title_bio_idx` (`title`,`bio`),
  CONSTRAINT `lawyer_profiles_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `lawyer_profiles_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ck_lawyer_age` CHECK ((`age` between 21 and 80)),
  CONSTRAINT `ck_lawyer_fee` CHECK (((`consultationFee` is null) or (`consultationFee` > 0))),
  CONSTRAINT `ck_lawyer_rating` CHECK (((`ratingAvg` between 0 and 5) and (`ratingCount` >= 0)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `lawyer_profiles`
--

LOCK TABLES `lawyer_profiles` WRITE;
/*!40000 ALTER TABLE `lawyer_profiles` DISABLE KEYS */;
INSERT INTO `lawyer_profiles` VALUES (129,'mona@bar.example',34,'Senior Associate','Commercial lawyer helping businesses with contracts, supplier disputes and company matters.','Arabic, English',10,'Egypt','BOTH',750.00,'EGP','Within 24 hours','photos/5653f55c0d2021ae7bdf74b2c03ca2b7.png','APPROVED',NULL,'2026-11-03 10:00:00.000',124,'2026-11-04 08:00:00.000',4.50,2,0,NULL,'2026-11-23 18:11:21.648','2026-11-29 00:35:24.445'),(130,'youssef.kamel@bar.example',52,'Managing Partner','Advises on company structuring, mergers and long-term commercial strategy.','Arabic, English',25,'Egypt','BOTH',1500.00,'EGP','Within 24 hours','photos/6d6f0be6f6507ffe8534455fc7062dd1.png','APPROVED',NULL,'2026-10-24 09:00:00.000',124,'2026-10-25 07:00:00.000',0.00,0,0,NULL,'2026-11-23 18:11:21.671','2026-11-29 00:35:24.619'),(131,'laila.mansour@bar.example',39,'Employment Lawyer','Supports employers and employees with contracts, disputes and labour-law compliance.','Arabic, English',14,'Egypt','BOTH',600.00,'EGP','Within 24 hours','photos/701cc95a4a7613748cb497a86fe37d94.png','APPROVED',NULL,'2026-10-24 09:00:00.000',124,'2026-10-25 07:00:00.000',0.00,0,0,NULL,'2026-11-23 18:11:21.690','2026-11-29 00:35:24.712'),(132,'hany.saleh@bar.example',47,'Senior Litigator','Represents clients before courts from case preparation to final judgment.','Arabic, English',20,'Egypt','BOTH',1000.00,'EGP','Within 24 hours','photos/ffe91069a1ea2e7a7fc7491eea3f7539.png','APPROVED',NULL,'2026-10-24 09:00:00.000',124,'2026-10-25 07:00:00.000',0.00,0,0,NULL,'2026-11-23 18:11:21.700','2026-11-29 00:35:24.836'),(133,'rania.fouad@bar.example',36,'IP Counsel','Protects trademarks, copyrights and brand assets.','Arabic, English',11,'Egypt','BOTH',800.00,'EGP','Within 24 hours','photos/78be0a53e2e1932c0bf09e4b4041225b.png','APPROVED',NULL,'2026-10-24 09:00:00.000',124,'2026-10-25 07:00:00.000',0.00,0,0,NULL,'2026-11-23 18:11:21.708','2026-11-29 00:35:24.939'),(134,'tamer.sobhy@bar.example',44,'Banking & Finance Lawyer','Advises on lending, financing structures and financial regulation.','Arabic, English',18,'Egypt','BOTH',1200.00,'EGP','Within 24 hours','photos/1bd1e9287cea948af75ab83191eb10c5.png','APPROVED',NULL,'2026-10-24 09:00:00.000',124,'2026-10-25 07:00:00.000',0.00,0,0,NULL,'2026-11-23 18:11:21.718','2026-11-29 00:35:25.022'),(135,'dina.helmy@bar.example',41,'Family Lawyer','Guides clients through marriage contracts, custody and inheritance matters.','Arabic, English',15,'Egypt','BOTH',500.00,'EGP','Within 24 hours','photos/c77f25087a5093876d4153740868826d.png','APPROVED',NULL,'2026-10-24 09:00:00.000',124,'2026-10-25 07:00:00.000',0.00,0,0,NULL,'2026-11-23 18:11:21.727','2026-11-29 00:35:25.110'),(136,'omar@bar.example',41,NULL,NULL,'Arabic, English',NULL,'Egypt','BOTH',NULL,'EGP',NULL,'photos/d9c082801370312682036ce25c0ea2d5.png','APPROVED',NULL,'2026-11-23 10:00:00.000',124,'2026-11-28 05:53:36.794',0.00,0,0,NULL,'2026-11-23 18:11:21.745','2026-11-29 00:35:25.226'),(137,'sara@bar.example',29,NULL,NULL,'Arabic, English',NULL,'Egypt','BOTH',NULL,'EGP',NULL,'photos/83a10c40540681b7e8f682e6cf6cc4a3.png','APPROVED',NULL,'2026-11-22 10:00:00.000',124,'2026-11-28 05:53:49.887',0.00,0,0,NULL,'2026-11-23 18:11:21.752','2026-11-29 00:35:25.317'),(138,'khaled@bar.example',37,NULL,NULL,'Arabic, English',NULL,'Egypt','BOTH',NULL,'EGP',NULL,'photos/80d8d03847020e8cb569f8f03b18e1ab.png','APPROVED',NULL,'2026-11-21 10:00:00.000',124,'2026-11-28 05:53:41.449',0.00,0,0,NULL,'2026-11-23 18:11:21.757','2026-11-29 00:35:25.416'),(139,'karim@bar.example',38,NULL,NULL,'Arabic, English',NULL,'Egypt','BOTH',NULL,'EGP',NULL,NULL,'REJECTED','Bar card number could not be verified.','2026-11-11 10:00:00.000',124,'2026-11-12 08:00:00.000',0.00,0,0,NULL,'2026-11-23 18:11:21.762','2026-11-23 18:11:21.762'),(140,'nour@bar.example',27,NULL,NULL,'Arabic, English',NULL,'Egypt','BOTH',NULL,'EGP',NULL,NULL,'DRAFT',NULL,NULL,NULL,NULL,0.00,0,0,NULL,'2026-11-23 18:11:21.768','2026-11-23 18:11:21.768'),(144,'ahmed.hafez@bar.example',55,'Managing Partner','Leads complex commercial matters and international arbitration for regional companies.','Arabic, English',28,'Cairo, Egypt','BOTH',1800.00,'EGP','Within 24 hours','photos/565e51366e572f95898de3ed77567db5.png','APPROVED',NULL,'2026-11-29 00:35:24.209',124,'2026-11-29 00:35:24.209',0.00,0,0,NULL,'2026-11-29 00:35:24.211','2026-11-29 00:35:25.516'),(145,'amr.ehab@bar.example',46,'Dispute Resolution','Handles commercial litigation and settlement negotiations from first notice to judgment.','Arabic, English',19,'Cairo, Egypt','BOTH',1100.00,'EGP','Within 24 hours','photos/ae4dbcc992c951b6ad9f7738527f4628.png','APPROVED',NULL,'2026-11-29 00:35:24.223',124,'2026-11-29 00:35:24.223',0.00,0,0,NULL,'2026-11-29 00:35:24.225','2026-11-29 00:35:25.602'),(146,'amr.hafez@bar.example',43,'Head of Procedures','Guides clients through court procedures, filings and government authorities.','Arabic, English',17,'Giza, Egypt','BOTH',900.00,'EGP','Within 24 hours','photos/e4e7d16249e8fa4886c92935f4edbd06.png','APPROVED',NULL,'2026-11-29 00:35:24.229',124,'2026-11-29 00:35:24.229',0.00,0,0,NULL,'2026-11-29 00:35:24.230','2026-11-29 00:35:25.706'),(147,'salma.fathy@bar.example',38,'Real Estate Counsel','Reviews property purchases, leases and off-plan contracts before you sign.','Arabic, English',12,'New Cairo, Egypt','BOTH',850.00,'EGP','Within 24 hours','photos/1ce90fbe72cf1c9bfbe33f44c7f00561.png','APPROVED',NULL,'2026-11-29 00:35:24.235',124,'2026-11-29 00:35:24.235',0.00,0,0,NULL,'2026-11-29 00:35:24.236','2026-11-29 00:35:25.796'),(148,'mostafa.ragab@bar.example',50,'Tax Partner','Advises companies and individuals on tax planning, audits and disputes with the Tax Authority.','Arabic, English',24,'Cairo, Egypt','BOTH',1500.00,'EGP','Within 24 hours','photos/76ce253e201818362fb9d6fc26ae3dbc.png','APPROVED',NULL,'2026-11-29 00:35:24.240',124,'2026-11-29 00:35:24.240',0.00,0,0,NULL,'2026-11-29 00:35:24.242','2026-11-29 00:35:25.879'),(149,'heba.lotfy@bar.example',40,'Family Law Specialist','Supports clients in divorce, custody, alimony and inheritance with care and discretion.','Arabic, English',15,'Alexandria, Egypt','BOTH',650.00,'EGP','Within 24 hours','photos/42b4309201fe480d34367952b5501ce6.png','APPROVED',NULL,'2026-11-29 00:35:24.246',124,'2026-11-29 00:35:24.246',0.00,0,0,NULL,'2026-11-29 00:35:24.247','2026-11-29 00:35:25.970'),(150,'karim.zaki@bar.example',45,'Criminal Defense Lawyer','Defends clients in criminal investigations and trials, including economic crimes.','Arabic, English',20,'Cairo, Egypt','BOTH',1200.00,'EGP','Within 24 hours','photos/d07af2f0e57e37ea5e57d2d766cfbb20.png','APPROVED',NULL,'2026-11-29 00:35:24.253',124,'2026-11-29 00:35:24.253',0.00,0,0,NULL,'2026-11-29 00:35:24.254','2026-11-29 00:35:26.077'),(151,'nada.soliman@bar.example',34,'Technology & Privacy Counsel','Helps startups with data protection, software licensing and online terms.','Arabic, English',9,'Smart Village, Giza','BOTH',950.00,'EGP','Within 24 hours','photos/c5f85bfdc21dcca10c446da6e3e7935d.png','APPROVED',NULL,'2026-11-29 00:35:24.258',124,'2026-11-29 00:35:24.258',0.00,0,0,NULL,'2026-11-29 00:35:24.260','2026-11-29 00:35:26.167'),(152,'sherif.mahmoud@bar.example',52,'Construction Lawyer','Advises contractors and developers on FIDIC contracts, delays and claims.','Arabic, English',25,'Cairo, Egypt','BOTH',1400.00,'EGP','Within 24 hours','photos/d8c180792cd1306ea8c41f74bd23912f.png','APPROVED',NULL,'2026-11-29 00:35:24.264',124,'2026-11-29 00:35:24.264',0.00,0,0,NULL,'2026-11-29 00:35:24.265','2026-11-29 00:35:26.249'),(153,'yasmin.adel@bar.example',36,'Immigration Lawyer','Handles residency permits, nationality files and work visas for families and companies.','Arabic, English',10,'Cairo, Egypt','BOTH',700.00,'EGP','Within 24 hours','photos/c6f25164d79872e66b827dea2f6fd512.png','APPROVED',NULL,'2026-11-29 00:35:24.270',124,'2026-11-29 00:35:24.270',0.00,0,0,NULL,'2026-11-29 00:35:24.271','2026-11-29 00:35:26.343'),(154,'hossam.eldin@bar.example',57,'Maritime Counsel','Represents shipowners and cargo interests in shipping and transport disputes.','Arabic, English',30,'Port Said, Egypt','BOTH',1600.00,'EGP','Within 24 hours','photos/3d43ce5c04065f64da2673e9ae0813a8.png','APPROVED',NULL,'2026-11-29 00:35:24.276',124,'2026-11-29 00:35:24.276',0.00,0,0,NULL,'2026-11-29 00:35:24.277','2026-11-29 00:35:26.434'),(155,'mai.ibrahim@bar.example',39,'Medical Law Attorney','Represents patients and hospitals in medical negligence and insurance claims.','Arabic, English',13,'Mansoura, Egypt','BOTH',800.00,'EGP','Within 24 hours','photos/b545c19a242a18722cfd3b05d357bf3d.png','APPROVED',NULL,'2026-11-29 00:35:24.282',124,'2026-11-29 00:35:24.282',0.00,0,0,NULL,'2026-11-29 00:35:24.283','2026-11-29 00:35:26.534'),(156,'tarek.nour@bar.example',42,'Employment Counsel','Drafts employment contracts and represents workers and employers before labour courts.','Arabic, English',16,'Alexandria, Egypt','BOTH',750.00,'EGP','Within 24 hours','photos/25ccb02a53eec3db406431ad7b7bf289.png','APPROVED',NULL,'2026-11-29 00:35:24.288',124,'2026-11-29 00:35:24.288',0.00,0,0,NULL,'2026-11-29 00:35:24.290','2026-11-29 00:35:26.625'),(157,'reem.kamal@bar.example',37,'Banking Lawyer','Advises on loans, guarantees and financial compliance for SMEs.','Arabic, English',11,'Cairo, Egypt','BOTH',1000.00,'EGP','Within 24 hours','photos/cb83eef24c81919672b8f73f0f426a8e.png','APPROVED',NULL,'2026-11-29 00:35:24.294',124,'2026-11-29 00:35:24.294',0.00,0,0,NULL,'2026-11-29 00:35:24.296','2026-11-29 00:35:26.713'),(158,'walid.saad@bar.example',48,'IP & Brands Lawyer','Registers and defends trademarks, patents and copyrights in Egypt and the region.','Arabic, English',21,'Cairo, Egypt','BOTH',1100.00,'EGP','Within 24 hours','photos/027ce9436cb3674e9935f11f180f6fa9.png','APPROVED',NULL,'2026-11-29 00:35:24.300',124,'2026-11-29 00:35:24.300',0.00,0,0,NULL,'2026-11-29 00:35:24.302','2026-11-29 00:35:26.801');
/*!40000 ALTER TABLE `lawyer_profiles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `lawyer_specializations`
--

DROP TABLE IF EXISTS `lawyer_specializations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `lawyer_specializations` (
  `lawyerId` int NOT NULL,
  `specializationId` int NOT NULL,
  PRIMARY KEY (`lawyerId`,`specializationId`),
  KEY `lawyer_specializations_specializationId_idx` (`specializationId`),
  CONSTRAINT `lawyer_specializations_lawyerId_fkey` FOREIGN KEY (`lawyerId`) REFERENCES `lawyer_profiles` (`userId`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `lawyer_specializations_specializationId_fkey` FOREIGN KEY (`specializationId`) REFERENCES `specializations` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `lawyer_specializations`
--

LOCK TABLES `lawyer_specializations` WRITE;
/*!40000 ALTER TABLE `lawyer_specializations` DISABLE KEYS */;
INSERT INTO `lawyer_specializations` VALUES (129,57),(130,57),(136,57),(144,57),(148,57),(129,58),(132,58),(139,58),(145,58),(146,58),(134,59),(157,59),(131,60),(137,60),(156,60),(133,61),(151,61),(158,61),(130,62),(132,63),(138,63),(150,63),(135,64),(149,64),(147,67),(148,68),(157,68),(146,69),(153,69),(153,70),(144,71),(145,71),(152,71),(151,72),(155,73),(154,74),(155,74),(147,75),(152,75),(154,76);
/*!40000 ALTER TABLE `lawyer_specializations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `legal_resources`
--

DROP TABLE IF EXISTS `legal_resources`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `legal_resources` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `kind` enum('LAW','RULINGS','GUIDE','TEMPLATE') COLLATE utf8mb4_unicode_ci NOT NULL,
  `sourceUrl` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `enabled` tinyint(1) NOT NULL DEFAULT '1',
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=33 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `legal_resources`
--

LOCK TABLES `legal_resources` WRITE;
/*!40000 ALTER TABLE `legal_resources` DISABLE KEYS */;
INSERT INTO `legal_resources` VALUES (29,'Egyptian Civil Code','LAW',NULL,1,'2026-11-23 18:11:21.895','2026-11-23 18:11:21.895'),(30,'Labour Law No. 12/2003','LAW',NULL,1,'2026-11-23 18:11:21.895','2026-11-23 18:11:21.895'),(31,'Court of Cassation Rulings','RULINGS',NULL,1,'2026-11-23 18:11:21.895','2026-11-23 18:11:21.895'),(32,'Commercial Code','LAW',NULL,0,'2026-11-23 18:11:21.895','2026-11-23 18:11:21.895');
/*!40000 ALTER TABLE `legal_resources` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `messages`
--

DROP TABLE IF EXISTS `messages`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `messages` (
  `id` int NOT NULL AUTO_INCREMENT,
  `conversationId` int NOT NULL,
  `senderId` int NOT NULL,
  `body` varchar(2000) COLLATE utf8mb4_unicode_ci NOT NULL,
  `readAt` datetime(3) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `messages_conversationId_id_idx` (`conversationId`,`id`),
  KEY `messages_senderId_idx` (`senderId`),
  CONSTRAINT `messages_conversationId_fkey` FOREIGN KEY (`conversationId`) REFERENCES `conversations` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `messages_senderId_fkey` FOREIGN KEY (`senderId`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `messages`
--

LOCK TABLES `messages` WRITE;
/*!40000 ALTER TABLE `messages` DISABLE KEYS */;
INSERT INTO `messages` VALUES (5,6,125,'Hello, I uploaded the cap table. When can we talk?','2026-11-28 22:59:57.364','2026-11-28 22:59:21.044'),(6,3,125,'hello mona','2026-11-28 23:07:00.682','2026-11-28 23:06:39.150');
/*!40000 ALTER TABLE `messages` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `notifications`
--

DROP TABLE IF EXISTS `notifications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `notifications` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `type` enum('CONSULTATION','CASE','APPOINTMENT','PAYMENT','VERIFICATION','COMPLAINT','REVIEW','SYSTEM','MESSAGE') COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `body` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL,
  `link` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `readAt` datetime(3) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `notifications_userId_readAt_createdAt_idx` (`userId`,`readAt`,`createdAt`),
  CONSTRAINT `notifications_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=66 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `notifications`
--

LOCK TABLES `notifications` WRITE;
/*!40000 ALTER TABLE `notifications` DISABLE KEYS */;
INSERT INTO `notifications` VALUES (53,125,'CONSULTATION','Consultation accepted','Mona Adel accepted your contract review request.','#dashboard','2026-11-27 23:52:02.606','2026-11-18 08:00:00.000'),(54,129,'CONSULTATION','New consultation request','Mariam Ali requested a business consultation.','#lawyer-dashboard','2026-11-28 06:07:57.342','2026-11-23 06:00:00.000'),(55,129,'REVIEW','New review','Mariam Ali rated you 5 stars.','#lawyer-rating','2026-11-15 08:00:00.000','2026-11-14 08:00:00.000'),(56,130,'CONSULTATION','New consultation request','Ahmed Hassan requested a business consultation: Shareholder agreement for a new startup','#lawyer-dashboard',NULL,'2026-11-28 04:51:29.359'),(57,125,'CONSULTATION','Consultation accepted','Youssef Kamel accepted your request.','#dashboard','2026-11-28 05:51:29.692','2026-11-28 04:52:15.672'),(58,126,'REVIEW','The lawyer replied to your review','Mona Adel replied to your review.','#dashboard',NULL,'2026-11-28 05:07:33.804'),(59,136,'VERIFICATION','Account verified','Your lawyer account was approved. Clients can now find and book you.','#lawyer-dashboard',NULL,'2026-11-28 05:53:36.810'),(60,138,'VERIFICATION','Account verified','Your lawyer account was approved. Clients can now find and book you.','#lawyer-dashboard',NULL,'2026-11-28 05:53:41.460'),(61,137,'VERIFICATION','Account verified','Your lawyer account was approved. Clients can now find and book you.','#lawyer-dashboard',NULL,'2026-11-28 05:53:49.898'),(62,129,'CONSULTATION','New consultation request','adhammahmud requested a criminal consultation: sdjklhuosege','#lawyer-dashboard','2026-11-28 06:07:57.342','2026-11-28 05:56:05.608'),(64,130,'MESSAGE','New message from Ahmed Hassan','Hello, I uploaded the cap table. When can we talk?','#chat','2026-11-28 22:59:57.364','2026-11-28 22:59:21.050'),(65,129,'MESSAGE','New message from Ahmed Hassan','hello mona','#chat','2026-11-28 23:07:00.682','2026-11-28 23:06:39.159');
/*!40000 ALTER TABLE `notifications` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `payments`
--

DROP TABLE IF EXISTS `payments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `payments` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ref` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `clientId` int NOT NULL,
  `lawyerId` int NOT NULL,
  `consultationId` int DEFAULT NULL,
  `purpose` enum('CONSULTATION','SUBSCRIPTION') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'CONSULTATION',
  `amount` decimal(12,2) NOT NULL,
  `currency` char(3) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'EGP',
  `provider` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `providerPaymentId` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `idempotencyKey` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('PENDING','SUCCEEDED','FAILED','REFUNDED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `failureReason` varchar(300) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `succeededAt` datetime(3) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `payments_ref_key` (`ref`),
  UNIQUE KEY `payments_clientId_idempotencyKey_key` (`clientId`,`idempotencyKey`),
  UNIQUE KEY `payments_providerPaymentId_key` (`providerPaymentId`),
  KEY `payments_lawyerId_status_idx` (`lawyerId`,`status`),
  KEY `payments_status_createdAt_idx` (`status`,`createdAt`),
  KEY `payments_consultationId_idx` (`consultationId`),
  CONSTRAINT `payments_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `client_profiles` (`userId`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `payments_consultationId_fkey` FOREIGN KEY (`consultationId`) REFERENCES `consultations` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `payments_lawyerId_fkey` FOREIGN KEY (`lawyerId`) REFERENCES `lawyer_profiles` (`userId`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `ck_payments_amount` CHECK ((`amount` > 0))
) ENGINE=InnoDB AUTO_INCREMENT=27 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `payments`
--

LOCK TABLES `payments` WRITE;
/*!40000 ALTER TABLE `payments` DISABLE KEYS */;
INSERT INTO `payments` VALUES (24,'LP-PAY-1001',126,129,57,'CONSULTATION',750.00,'EGP','demo','demo_LP-PAY-1001','seed-LP-PAY-1001','SUCCEEDED',NULL,'2026-11-16 08:00:00.000','2026-11-23 18:11:21.837','2026-11-23 18:11:21.837'),(25,'LP-PAY-1002',125,129,58,'CONSULTATION',750.00,'EGP','demo','demo_LP-PAY-1002','seed-LP-PAY-1002','SUCCEEDED',NULL,'2026-11-16 08:00:00.000','2026-11-23 18:11:21.851','2026-11-23 18:11:21.851'),(26,'LP-PAY-1003',125,129,56,'CONSULTATION',750.00,'EGP','demo','demo_LP-PAY-1003','seed-LP-PAY-1003','SUCCEEDED',NULL,'2026-11-16 08:00:00.000','2026-11-23 18:11:21.861','2026-11-23 18:11:21.861');
/*!40000 ALTER TABLE `payments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `payouts`
--

DROP TABLE IF EXISTS `payouts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `payouts` (
  `id` int NOT NULL AUTO_INCREMENT,
  `lawyerId` int NOT NULL,
  `amount` decimal(12,2) NOT NULL,
  `currency` char(3) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'EGP',
  `status` enum('REQUESTED','PAID','FAILED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'REQUESTED',
  `provider` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `providerRef` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `payouts_providerRef_key` (`providerRef`),
  KEY `payouts_lawyerId_status_idx` (`lawyerId`,`status`),
  CONSTRAINT `payouts_lawyerId_fkey` FOREIGN KEY (`lawyerId`) REFERENCES `lawyer_profiles` (`userId`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `ck_payouts_amount` CHECK ((`amount` > 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `payouts`
--

LOCK TABLES `payouts` WRITE;
/*!40000 ALTER TABLE `payouts` DISABLE KEYS */;
/*!40000 ALTER TABLE `payouts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `refresh_tokens`
--

DROP TABLE IF EXISTS `refresh_tokens`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `refresh_tokens` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `tokenHash` char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `familyId` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `expiresAt` datetime(3) NOT NULL,
  `revokedAt` datetime(3) DEFAULT NULL,
  `replacedById` int DEFAULT NULL,
  `userAgent` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ip` varchar(45) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `refresh_tokens_tokenHash_key` (`tokenHash`),
  UNIQUE KEY `refresh_tokens_replacedById_key` (`replacedById`),
  KEY `refresh_tokens_userId_idx` (`userId`),
  KEY `refresh_tokens_familyId_idx` (`familyId`),
  KEY `refresh_tokens_expiresAt_idx` (`expiresAt`),
  CONSTRAINT `refresh_tokens_replacedById_fkey` FOREIGN KEY (`replacedById`) REFERENCES `refresh_tokens` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `refresh_tokens_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=94 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `refresh_tokens`
--

LOCK TABLES `refresh_tokens` WRITE;
/*!40000 ALTER TABLE `refresh_tokens` DISABLE KEYS */;
INSERT INTO `refresh_tokens` VALUES (26,125,'76cff3f4168f4cf824ba9addf7347c4f1e2496b27093121bbc1c800eee5b9b9b','7f2d8f80-da50-4875-8f05-63f29f374129','2026-11-30 18:14:56.404',NULL,NULL,'node','::1','2026-11-23 18:14:56.406'),(27,124,'76ba03cd5acc3aed9eb2bea71a86b0ae3ce509ed3f36b61b40db4bede06aab58','30607286-00f4-434f-8ce1-3fdb9a864f71','2026-11-30 18:14:56.805',NULL,NULL,'node','::1','2026-11-23 18:14:56.807'),(28,125,'163e6edd249886a4885b180d8c65fd38cb69e8fd87f4f8818ba8dbf6302684f4','af84be7f-6725-4ec9-9c9d-9b58411bd220','2026-11-30 18:26:11.728','2026-11-23 18:26:33.679',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/6.28899.6 Chrome/156.0.8078.100 Safari/537.36 MSIX','::1','2026-11-23 18:26:11.729'),(29,124,'fa7803a34bfa2d4dab5e1ab634723ea29c82b63831a15455c05f234f2a101ef1','1f262f9e-b95e-4d91-b7ec-20a183654839','2026-11-30 18:26:38.792','2026-11-23 18:27:00.528',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/6.28899.6 Chrome/156.0.8078.100 Safari/537.36 MSIX','::1','2026-11-23 18:26:38.794'),(30,124,'4329a99815a2fdd10bd5edca5cd857c29cdffcde070c3843db8e695085962c9e','77d96210-876f-4a79-b244-36ce3fc0a933','2026-11-30 18:27:10.554',NULL,NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/6.28899.6 Chrome/156.0.8078.100 Safari/537.36 MSIX','::1','2026-11-23 18:27:10.555'),(31,125,'8283d6e832de8b7f4590118caaa80867c2f713e914eb3825f16bef5b59eac020','cb402658-5c1b-4136-828a-ea1b6279e955','2026-12-04 23:49:57.818','2026-11-27 23:53:06.682',32,'Mozilla/5.0 (Linux; Android 8.0.0; SM-G955U Build/R16NW) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/116.0.0.0 Mobile Safari/537.36','::1','2026-11-27 23:49:57.821'),(32,125,'5cea6a033cb003bac1494ab10db0efeec61e91f522f5dbb71c68dad9ac7fc46d','cb402658-5c1b-4136-828a-ea1b6279e955','2026-12-04 23:53:06.697','2026-11-27 23:53:36.334',33,'Mozilla/5.0 (Linux; Android 8.0.0; SM-G955U Build/R16NW) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/116.0.0.0 Mobile Safari/537.36','::1','2026-11-27 23:53:06.699'),(33,125,'ee12f26b68ac4d3e306568500682840fe9d752893b24e43e74b9b188f1674087','cb402658-5c1b-4136-828a-ea1b6279e955','2026-12-04 23:53:36.345','2026-11-27 23:53:40.497',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-27 23:53:36.347'),(34,124,'ea7a3ce9693b0d5758ab96c5d218e39d32cef7dae2686a749c8b8a16e09e21a4','6131e04d-c9ca-44c7-8b24-22a78e7521df','2026-12-04 23:53:56.973','2026-11-27 23:55:49.113',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-27 23:53:56.975'),(35,125,'317e3ef114bbc8187caadd78baafacf80fb0d8eb056c01514337328e01c67451','5b24db73-ce0a-4d8a-9f6d-b0a695c238e9','2026-12-04 23:56:04.225','2026-11-27 23:56:36.561',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-27 23:56:04.229'),(36,129,'cfc45fc6256f58efc43797d31e829183b6263a0ffb59e78926eef3336eff53c6','cf7b4aa1-e2cb-4060-8108-a4221c902a03','2026-12-04 23:56:41.777','2026-11-27 23:58:12.967',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-27 23:56:41.779'),(37,124,'68966c46140b14db3bca92dbfc6efa2807c2cdd93e002890aba474a0b581d298','9c70ccb6-ef12-4aa5-ac78-a24f6f67d081','2026-12-05 00:06:54.718','2026-11-28 00:35:08.748',38,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-28 00:06:54.720'),(38,124,'025b3a019905e0f71dafc5d6bff1fa275bdd5426956dd457342ee9d1522891e0','9c70ccb6-ef12-4aa5-ac78-a24f6f67d081','2026-12-05 00:35:08.842','2026-11-28 00:35:13.820',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-28 00:35:08.844'),(39,125,'c5bc80ed37a56699a66806d44660f79078123f2b6eca64a895b2c7413bc52612','17d4b584-f4c5-4fda-a3c6-74c0483a549f','2026-12-05 00:35:28.027','2026-11-28 00:36:25.756',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-28 00:35:28.030'),(40,129,'9228b6fe53b8e691886230a0a23675496056d41c1809ba1b96594be8d52ca5d1','990cf573-889d-46a1-b8f3-c0a0d14a5b68','2026-12-05 00:36:29.306','2026-11-28 05:49:13.754',51,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-28 00:36:29.308'),(41,125,'3020380a17ab09ab3bc63acc4560d33233c2e9e8bee5883b8f24579818a58867','766c3406-dff8-465a-a920-320b0ad97464','2026-12-05 04:50:55.248','2026-11-28 04:51:38.130',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/6.28899.6 Chrome/156.0.8078.100 Safari/537.36 MSIX','::1','2026-11-28 04:50:55.250'),(42,130,'05a73776d21ae240c7df6d212b494b23ccaa47b99dc6c65b1b48b62104a509d2','0e54ec20-d5ae-4b1e-9537-0586a2baedb7','2026-12-05 04:51:47.702','2026-11-28 04:52:01.827',43,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/6.28899.6 Chrome/156.0.8078.100 Safari/537.36 MSIX','::1','2026-11-28 04:51:47.703'),(43,130,'9a07221fe625a44cde92da3b65c04aa5b901220ba12eec2c58a9dd5c404c3f21','0e54ec20-d5ae-4b1e-9537-0586a2baedb7','2026-12-05 04:52:01.833','2026-11-28 04:52:39.809',44,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/6.28899.6 Chrome/156.0.8078.100 Safari/537.36 MSIX','::1','2026-11-28 04:52:01.835'),(44,130,'043cfad55336b10233fac69484294fcb6c0324917773bdf3e0cd766d16edad2d','0e54ec20-d5ae-4b1e-9537-0586a2baedb7','2026-12-05 04:52:39.814','2026-11-28 04:52:47.736',45,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/6.28899.6 Chrome/156.0.8078.100 Safari/537.36 MSIX','::1','2026-11-28 04:52:39.816'),(45,130,'ecdabefbf450ebb6fe9e6ddd747b3f431f13a18c5f8018aced8782d29e89a63c','0e54ec20-d5ae-4b1e-9537-0586a2baedb7','2026-12-05 04:52:47.741','2026-11-28 04:53:02.544',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/6.28899.6 Chrome/156.0.8078.100 Safari/537.36 MSIX','::1','2026-11-28 04:52:47.743'),(46,125,'68c6b43d8f43a739df8910b0097f6c3fd4c2dba461c528b893d6f17824123cde','166b9828-85c0-481f-817f-89711fe62409','2026-12-05 04:53:12.197','2026-11-28 05:06:11.749',47,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/6.28899.6 Chrome/156.0.8078.100 Safari/537.36 MSIX','::1','2026-11-28 04:53:12.198'),(47,125,'fb9c0f4c844103917810510ad1d8c4807f29102c9624377a097fb92e7553b825','166b9828-85c0-481f-817f-89711fe62409','2026-12-05 05:06:11.817','2026-11-28 05:06:17.963',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/6.28899.6 Chrome/156.0.8078.100 Safari/537.36 MSIX','::1','2026-11-28 05:06:11.819'),(48,124,'22a05b98cc33cc041a0edcb3d3f32fe2d94934741b78a90b901da58d09c48877','bdb64539-1f36-49d7-986c-aa470deaf8e7','2026-12-05 05:06:26.974','2026-11-28 05:07:14.336',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/6.28899.6 Chrome/156.0.8078.100 Safari/537.36 MSIX','::1','2026-11-28 05:06:26.976'),(49,129,'debf5a9d2a6f91ac003c8e5cfdea524dd22d05b37f7209edf681a8715eba79ed','aa2da5a2-8a22-4a40-9310-cff0bca97054','2026-12-05 05:07:21.852','2026-11-28 05:07:59.410',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/6.28899.6 Chrome/156.0.8078.100 Safari/537.36 MSIX','::1','2026-11-28 05:07:21.854'),(50,130,'96bfa6b2894919e6f3444d70dfcd8d09f11d8be7ddd1c4bbdbb0aa983fbabaf2','f77d6872-7128-42fd-9500-2b5b0a307cde','2026-12-05 05:08:07.289',NULL,NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/6.28899.6 Chrome/156.0.8078.100 Safari/537.36 MSIX','::1','2026-11-28 05:08:07.291'),(51,129,'b27a7fe316ef334696a28558140ad4da47314608d08aff56177a41eb4ccd0b03','990cf573-889d-46a1-b8f3-c0a0d14a5b68','2026-12-05 05:49:13.845','2026-11-28 05:49:17.365',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-28 05:49:13.847'),(52,125,'a3a96f2c9a5876a83967dcba722e22bda4479c332c34d353d23a4e1c7797da56','e52c8569-a9bd-4c66-877d-f59704f00f9b','2026-12-05 05:50:26.264','2026-11-28 05:51:52.559',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-28 05:50:26.266'),(53,124,'b39538cf3ea2484e725dee11cbf1cbef4b279d72791daa32a6000226cb0939e4','87868151-13ed-4285-9ed5-aef5c2d178e4','2026-12-05 05:53:10.090','2026-11-28 05:53:52.158',54,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-28 05:53:10.091'),(54,124,'571cb4e57cafdb3cfe1e39a2e7ebc53458ffed116f9878f9720b65fee2adb9b8','87868151-13ed-4285-9ed5-aef5c2d178e4','2026-12-05 05:53:52.173','2026-11-28 05:53:52.326',55,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-28 05:53:52.175'),(55,124,'cf2777bca82aea272c17ae84f52710763f9f73cfaa66d9822e2c262451cebe4e','87868151-13ed-4285-9ed5-aef5c2d178e4','2026-12-05 05:53:52.335','2026-11-28 05:53:55.691',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-28 05:53:52.336'),(57,125,'7c6912ae8eb4348ca6739ce95f296d0b287fbdb673f97666a6420355fa994afd','9a16a360-184d-41b4-9efa-45b7291bfc39','2026-12-05 06:05:13.984','2026-11-28 06:05:21.489',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-28 06:05:13.987'),(58,125,'1401f8a405ab46d9c1c02aae45de458de78d79e995dad069f39c265847911d10','9a4b21bb-141d-43b9-9071-3616c4c53cc8','2026-12-05 06:05:36.527','2026-11-28 06:06:07.254',59,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-28 06:05:36.529'),(59,125,'fd00118185c52522bca714174aa632b1f86529dd1bd0964d185df595e72d9ea7','9a4b21bb-141d-43b9-9071-3616c4c53cc8','2026-12-05 06:06:07.287','2026-11-28 06:06:09.713',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-28 06:06:07.289'),(61,129,'8be2a7f3e19369bedd5e2e7fe6bf727af6511c664dad221698292317e42f0ede','3cbf704d-5612-4fa5-83b9-13b5338c979a','2026-12-05 06:07:44.514','2026-11-28 06:08:13.494',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-28 06:07:44.516'),(64,124,'700359fd443f25aab94f210bd5fee3a4cdaa546bd532d4a8043b9c1a8c8fc383','6008cb1d-ebc0-4cbf-bbed-80145395a23b','2026-12-05 06:22:26.842','2026-11-28 06:25:00.887',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-28 06:22:26.843'),(69,124,'1a74f59a355883a36fa06471b46eb9287570c2cd0b23b63d2b46b6d5a04c55be','90bf5e93-1537-488a-8c71-ca6db5431129','2026-12-05 06:27:59.677','2026-11-28 06:28:08.651',70,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-28 06:27:59.679'),(70,124,'7d8f7ab90431dce284d2784ec24880d3d09240714151f61faa96d326fa3c80b1','90bf5e93-1537-488a-8c71-ca6db5431129','2026-12-05 06:28:08.673','2026-11-28 06:28:57.701',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-28 06:28:08.676'),(74,124,'8b00f733c2d4feb9809b86ea7660aac341a5152e23200f1a99fa6a5725c3286e','e80fe482-9865-4527-b896-9bd711ee161f','2026-12-05 06:33:47.531','2026-11-28 06:35:28.637',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-28 06:33:47.533'),(76,124,'48fed99dbcc775d6e8380a61eaf6c0643ab27f224e0838e32f00784679506ce4','dced1b91-bd3f-4fa5-89e7-8a6834a170b6','2026-12-05 06:37:39.992','2026-11-28 06:39:13.309',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-28 06:37:39.993'),(78,129,'e59df4c92239b184e128d3c51fcb2a99bad932f491798122c1b71eb77b04ae9c','977ed982-75d4-4148-b2da-705ac47dca23','2026-12-05 06:40:09.910','2026-11-28 06:40:34.904',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-28 06:40:09.911'),(80,129,'0054fd57b073b37d5690b0b8c6c784846a073feffb5b676028697f19e99dd445','18252192-4ec1-4af3-ac89-5e3c2135403d','2026-12-05 06:41:39.852','2026-11-28 06:43:24.126',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-28 06:41:39.853'),(81,125,'ce22264fd5603d94df8931560725ff560403a8b1881a68edc3705da95d018f4a','d623fa95-9849-43e2-82cc-6c219e56fc5d','2026-12-05 22:53:56.440','2026-11-28 22:58:59.732',82,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/6.28899.6 Chrome/156.0.8078.100 Safari/537.36 MSIX','::1','2026-11-28 22:53:56.445'),(82,125,'e010c9387269dec087448db77bfeeca077123313e87d6e3f2a0055d44bf2d57b','d623fa95-9849-43e2-82cc-6c219e56fc5d','2026-12-05 22:58:59.740','2026-11-28 22:59:27.752',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/6.28899.6 Chrome/156.0.8078.100 Safari/537.36 MSIX','::1','2026-11-28 22:58:59.741'),(83,130,'20b96da3561605a991d085d2ad46e77e6f139c7225da73ab6261abd4f6bc4ba9','3eaa6c11-d7dd-4933-8f86-6ff459db439d','2026-12-05 22:59:38.748','2026-11-28 23:00:07.947',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/6.28899.6 Chrome/156.0.8078.100 Safari/537.36 MSIX','::1','2026-11-28 22:59:38.750'),(84,124,'a257b0a5ac91f40ef085eddec3ed3be310f43e0896ba2aa6f298a14265d6a8af','cc7bfc2f-4cb5-485a-b622-32483a836447','2026-12-05 23:00:14.473','2026-11-28 23:11:19.577',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/6.28899.6 Chrome/156.0.8078.100 Safari/537.36 MSIX','::1','2026-11-28 23:00:14.474'),(85,125,'207f5bcdde15a7c5ff643af7a47426a09081209e4007b6d07ee40fa2d1afb680','3fb5b08a-2540-414c-8ff8-cc8b7dccf606','2026-12-05 23:05:15.183','2026-11-28 23:06:42.914',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-28 23:05:15.186'),(86,129,'a7b0182c6cb98f76531b96da66a30e4f2b2a1914018240de22a34f0c2bf65ff7','7af8f5a4-b823-4fe4-8397-935972c124ee','2026-12-05 23:06:55.738','2026-11-28 23:07:34.437',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-28 23:06:55.741'),(87,125,'a6b9996d74fe72bd8b28dd785e671917b30efed822328eab9787b700ca048e22','389364b4-2f47-4a9e-ac15-4cda85d53021','2026-12-05 23:07:46.364','2026-11-28 23:08:56.429',88,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-28 23:07:46.366'),(88,125,'781b6780a6a0573b50d4c2306bf5088b6ffce9e9b41dbec2d6e1cf6b5cb568f3','389364b4-2f47-4a9e-ac15-4cda85d53021','2026-12-05 23:08:56.439','2026-11-28 23:09:02.977',89,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-28 23:08:56.440'),(89,125,'091548f317f5c07d003b94923cf7326dac9fdb34743a8ec379c7ff05c725d1d7','389364b4-2f47-4a9e-ac15-4cda85d53021','2026-12-05 23:09:02.988',NULL,NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36','::1','2026-11-28 23:09:02.989'),(90,125,'2137abe4dfdbe76276a1729a7bf355a62d5dad1d7880dc3c2fbc9ce4b75a0ab1','bc7546da-c2a6-4449-92bb-88281ac7bab5','2026-12-05 23:11:28.919','2026-11-28 23:11:33.716',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/6.28899.6 Chrome/156.0.8078.100 Safari/537.36 MSIX','::1','2026-11-28 23:11:28.921'),(91,125,'2cff04b6fb6c47cb24b0b84ce23825e77f1a65b99ecf92dde0efcaf5318f4f74','69915ccc-5449-428f-b7bd-c6b8663ee1c3','2026-12-05 23:11:41.676',NULL,NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/6.28899.6 Chrome/156.0.8078.100 Safari/537.36 MSIX','::1','2026-11-28 23:11:41.678'),(92,125,'87553b43dcd23b80d5581b2063cec2c6dc5f0d37f4f162ea61078fa777b1d16e','e1553e7c-b285-483e-b182-82cff242db79','2026-12-06 00:27:24.581','2026-11-29 00:35:33.564',NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/6.28899.6 Chrome/156.0.8078.100 Safari/537.36 MSIX','::1','2026-11-29 00:27:24.583'),(93,125,'35aacb27546b3e0d76c2505b23c39d0bdc6fa96a73a7d6f46b68a8b5c4b4b89d','eb851354-f5de-4242-9c54-4929a0155616','2026-12-06 00:35:40.582',NULL,NULL,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/6.28899.6 Chrome/156.0.8078.100 Safari/537.36 MSIX','::1','2026-11-29 00:35:40.584');
/*!40000 ALTER TABLE `refresh_tokens` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `reviews`
--

DROP TABLE IF EXISTS `reviews`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `reviews` (
  `id` int NOT NULL AUTO_INCREMENT,
  `consultationId` int NOT NULL,
  `clientId` int NOT NULL,
  `lawyerId` int NOT NULL,
  `rating` tinyint unsigned NOT NULL,
  `comment` varchar(1000) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` enum('PUBLISHED','HIDDEN') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PUBLISHED',
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  `lawyerReply` varchar(1000) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `repliedAt` datetime(3) DEFAULT NULL,
  `reportReason` varchar(300) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reportedAt` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `reviews_consultationId_key` (`consultationId`),
  KEY `reviews_lawyerId_status_createdAt_idx` (`lawyerId`,`status`,`createdAt`),
  KEY `reviews_clientId_idx` (`clientId`),
  KEY `reviews_reportedAt_idx` (`reportedAt`),
  CONSTRAINT `reviews_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `client_profiles` (`userId`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `reviews_consultationId_fkey` FOREIGN KEY (`consultationId`) REFERENCES `consultations` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `reviews_lawyerId_fkey` FOREIGN KEY (`lawyerId`) REFERENCES `lawyer_profiles` (`userId`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `ck_reviews_rating` CHECK ((`rating` between 1 and 5))
) ENGINE=InnoDB AUTO_INCREMENT=18 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `reviews`
--

LOCK TABLES `reviews` WRITE;
/*!40000 ALTER TABLE `reviews` DISABLE KEYS */;
INSERT INTO `reviews` VALUES (16,57,126,129,5,'Clear explanations and very good follow-up before signing.','PUBLISHED','2026-11-14 08:00:00.000','2026-11-28 05:07:44.180',NULL,NULL,NULL,NULL),(17,58,125,129,4,'Helpful advice and organised communication.','PUBLISHED','2026-11-05 08:00:00.000','2026-11-23 18:11:21.824',NULL,NULL,NULL,NULL);
/*!40000 ALTER TABLE `reviews` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `specializations`
--

DROP TABLE IF EXISTS `specializations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `specializations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `specializations_name_key` (`name`),
  UNIQUE KEY `specializations_slug_key` (`slug`)
) ENGINE=InnoDB AUTO_INCREMENT=77 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `specializations`
--

LOCK TABLES `specializations` WRITE;
/*!40000 ALTER TABLE `specializations` DISABLE KEYS */;
INSERT INTO `specializations` VALUES (57,'Corporate & Commercial','corporate-commercial','2026-11-23 18:11:21.476'),(58,'Dispute Resolution','dispute-resolution','2026-11-23 18:11:21.490'),(59,'Banking & Finance','banking-finance','2026-11-23 18:11:21.499'),(60,'Employment Law','employment-law','2026-11-23 18:11:21.512'),(61,'Intellectual Property','intellectual-property','2026-11-23 18:11:21.523'),(62,'M&A','m-and-a','2026-11-23 18:11:21.532'),(63,'Criminal Law','criminal-law','2026-11-23 18:11:21.543'),(64,'Family Law','family-law','2026-11-23 18:11:21.551'),(67,'Real Estate Law','real-estate','2026-11-29 00:35:24.117'),(68,'Tax Law','tax-law','2026-11-29 00:35:24.126'),(69,'Administrative Law','administrative-law','2026-11-29 00:35:24.130'),(70,'Immigration & Nationality','immigration-nationality','2026-11-29 00:35:24.134'),(71,'Arbitration','arbitration','2026-11-29 00:35:24.138'),(72,'Technology & Data Privacy','technology-data-privacy','2026-11-29 00:35:24.141'),(73,'Medical Malpractice','medical-malpractice','2026-11-29 00:35:24.145'),(74,'Insurance Law','insurance-law','2026-11-29 00:35:24.148'),(75,'Construction Law','construction-law','2026-11-29 00:35:24.151'),(76,'Maritime & Transport','maritime-transport','2026-11-29 00:35:24.154');
/*!40000 ALTER TABLE `specializations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` int NOT NULL AUTO_INCREMENT,
  `email` varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL,
  `phone` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `passwordHash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `role` enum('CLIENT','LAWYER','ADMIN') COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('ACTIVE','SUSPENDED','DELETED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ACTIVE',
  `suspendReason` varchar(300) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `lastLoginAt` datetime(3) DEFAULT NULL,
  `passwordChangedAt` datetime(3) DEFAULT NULL,
  `deletedAt` datetime(3) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  `fullName` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `users_email_key` (`email`),
  KEY `users_role_status_idx` (`role`,`status`),
  KEY `users_createdAt_idx` (`createdAt`),
  KEY `users_fullName_idx` (`fullName`)
) ENGINE=InnoDB AUTO_INCREMENT=159 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES (124,'admin@lawpulse.test','+20 100 000 0001','$2b$12$61f6DISNSVym/uu3j/biGOM3RJ3RSNv9ZPaUFEqjhRacxHaUTn6da','ADMIN','ACTIVE',NULL,'2026-11-28 23:00:14.467',NULL,NULL,'2026-10-24 07:00:00.000','2026-11-28 23:00:14.469','Nadia Kamal'),(125,'client@lawpulse.test','+20 101 000 1006','$2b$12$dw8gdLzpmTsF.JqpaA8t.uIsPqfgc1YqCHMYeWE9DqKy6SU2QHtFK','CLIENT','ACTIVE',NULL,'2026-11-29 00:35:40.571',NULL,NULL,'2026-11-17 08:00:00.000','2026-11-29 00:35:40.573','Ahmed Hassan'),(126,'mariam@lawpulse.test','+20 101 000 1005','$2b$12$dw8gdLzpmTsF.JqpaA8t.uIsPqfgc1YqCHMYeWE9DqKy6SU2QHtFK','CLIENT','ACTIVE',NULL,NULL,NULL,NULL,'2026-11-18 08:00:00.000','2026-11-23 18:11:21.587','Mariam Ali'),(127,'youssef@lawpulse.test','+20 101 000 1004','$2b$12$dw8gdLzpmTsF.JqpaA8t.uIsPqfgc1YqCHMYeWE9DqKy6SU2QHtFK','CLIENT','SUSPENDED','Repeated no-shows',NULL,NULL,NULL,'2026-11-19 08:00:00.000','2026-11-23 18:11:21.627','Youssef Adel'),(128,'sara.m@lawpulse.test','+20 101 000 1003','$2b$12$dw8gdLzpmTsF.JqpaA8t.uIsPqfgc1YqCHMYeWE9DqKy6SU2QHtFK','CLIENT','ACTIVE',NULL,NULL,NULL,NULL,'2026-11-20 08:00:00.000','2026-11-23 18:11:21.642','Sara Mahmoud'),(129,'lawyer@lawpulse.test','+20 102 000 2020','$2b$12$sBFjH6OFBy0Q5peZMPIGRuYs/NjPQHb6TR0Nsi/Giflhm/wEJ/83u','LAWYER','ACTIVE',NULL,'2026-11-28 23:06:55.735',NULL,NULL,'2026-11-03 08:00:00.000','2026-11-28 23:06:55.737','Mona Adel'),(130,'youssef.kamel@lawpulse.test','+20 102 000 2030','$2b$12$sBFjH6OFBy0Q5peZMPIGRuYs/NjPQHb6TR0Nsi/Giflhm/wEJ/83u','LAWYER','ACTIVE',NULL,'2026-11-28 22:59:38.742',NULL,NULL,'2026-10-24 07:00:00.000','2026-11-28 22:59:38.743','Youssef Kamel'),(131,'laila.mansour@lawpulse.test','+20 102 000 2030','$2b$12$sBFjH6OFBy0Q5peZMPIGRuYs/NjPQHb6TR0Nsi/Giflhm/wEJ/83u','LAWYER','ACTIVE',NULL,NULL,NULL,NULL,'2026-10-24 07:00:00.000','2026-11-23 18:11:21.690','Laila Mansour'),(132,'hany.saleh@lawpulse.test','+20 102 000 2030','$2b$12$sBFjH6OFBy0Q5peZMPIGRuYs/NjPQHb6TR0Nsi/Giflhm/wEJ/83u','LAWYER','ACTIVE',NULL,NULL,NULL,NULL,'2026-10-24 07:00:00.000','2026-11-23 18:11:21.700','Hany Saleh'),(133,'rania.fouad@lawpulse.test','+20 102 000 2030','$2b$12$sBFjH6OFBy0Q5peZMPIGRuYs/NjPQHb6TR0Nsi/Giflhm/wEJ/83u','LAWYER','ACTIVE',NULL,NULL,NULL,NULL,'2026-10-24 07:00:00.000','2026-11-23 18:11:21.708','Rania Fouad'),(134,'tamer.sobhy@lawpulse.test','+20 102 000 2030','$2b$12$sBFjH6OFBy0Q5peZMPIGRuYs/NjPQHb6TR0Nsi/Giflhm/wEJ/83u','LAWYER','ACTIVE',NULL,NULL,NULL,NULL,'2026-10-24 07:00:00.000','2026-11-23 18:11:21.718','Tamer Sobhy'),(135,'dina.helmy@lawpulse.test','+20 102 000 2030','$2b$12$sBFjH6OFBy0Q5peZMPIGRuYs/NjPQHb6TR0Nsi/Giflhm/wEJ/83u','LAWYER','ACTIVE',NULL,NULL,NULL,NULL,'2026-10-24 07:00:00.000','2026-11-23 18:11:21.727','Dina Helmy'),(136,'omar@lawpulse.test','+20 102 000 2000','$2b$12$sBFjH6OFBy0Q5peZMPIGRuYs/NjPQHb6TR0Nsi/Giflhm/wEJ/83u','LAWYER','ACTIVE',NULL,NULL,NULL,NULL,'2026-11-23 08:00:00.000','2026-11-23 18:11:21.745','Omar Nabil'),(137,'sara@lawpulse.test','+20 102 000 2001','$2b$12$sBFjH6OFBy0Q5peZMPIGRuYs/NjPQHb6TR0Nsi/Giflhm/wEJ/83u','LAWYER','ACTIVE',NULL,NULL,NULL,NULL,'2026-11-22 08:00:00.000','2026-11-23 18:11:21.752','Sara Youssef'),(138,'khaled@lawpulse.test','+20 102 000 2002','$2b$12$sBFjH6OFBy0Q5peZMPIGRuYs/NjPQHb6TR0Nsi/Giflhm/wEJ/83u','LAWYER','ACTIVE',NULL,NULL,NULL,NULL,'2026-11-21 08:00:00.000','2026-11-23 18:11:21.757','Khaled Fawzy'),(139,'karim@lawpulse.test','+20 102 000 2012','$2b$12$sBFjH6OFBy0Q5peZMPIGRuYs/NjPQHb6TR0Nsi/Giflhm/wEJ/83u','LAWYER','ACTIVE',NULL,NULL,NULL,NULL,'2026-11-11 08:00:00.000','2026-11-23 18:11:21.762','Karim Mostafa'),(140,'new.lawyer@lawpulse.test','+20 102 000 2000','$2b$12$sBFjH6OFBy0Q5peZMPIGRuYs/NjPQHb6TR0Nsi/Giflhm/wEJ/83u','LAWYER','ACTIVE',NULL,NULL,NULL,NULL,'2026-11-23 08:00:00.000','2026-11-23 18:11:21.768','Nour Samir'),(144,'ahmed.hafez@lawpulse.test','+20 1074871790','$2b$10$ewHAnnS5/3xoxpDzmAqyu.yfgM2oEc7Qs0YQsy2Hv1RDlpe75weQS','LAWYER','ACTIVE',NULL,NULL,NULL,NULL,'2026-11-29 00:35:24.211','2026-11-29 00:35:24.211','Ahmed Hafez'),(145,'amr.ehab@lawpulse.test','+20 1055703989','$2b$10$ewHAnnS5/3xoxpDzmAqyu.yfgM2oEc7Qs0YQsy2Hv1RDlpe75weQS','LAWYER','ACTIVE',NULL,NULL,NULL,NULL,'2026-11-29 00:35:24.225','2026-11-29 00:35:24.225','Amr Ehab'),(146,'amr.hafez@lawpulse.test','+20 1022621768','$2b$10$ewHAnnS5/3xoxpDzmAqyu.yfgM2oEc7Qs0YQsy2Hv1RDlpe75weQS','LAWYER','ACTIVE',NULL,NULL,NULL,NULL,'2026-11-29 00:35:24.230','2026-11-29 00:35:24.230','Amr Hafez'),(147,'salma.fathy@lawpulse.test','+20 1084995362','$2b$10$ewHAnnS5/3xoxpDzmAqyu.yfgM2oEc7Qs0YQsy2Hv1RDlpe75weQS','LAWYER','ACTIVE',NULL,NULL,NULL,NULL,'2026-11-29 00:35:24.236','2026-11-29 00:35:24.236','Salma Fathy'),(148,'mostafa.ragab@lawpulse.test','+20 1036579980','$2b$10$ewHAnnS5/3xoxpDzmAqyu.yfgM2oEc7Qs0YQsy2Hv1RDlpe75weQS','LAWYER','ACTIVE',NULL,NULL,NULL,NULL,'2026-11-29 00:35:24.242','2026-11-29 00:35:24.242','Mostafa Ragab'),(149,'heba.lotfy@lawpulse.test','+20 1077180828','$2b$10$ewHAnnS5/3xoxpDzmAqyu.yfgM2oEc7Qs0YQsy2Hv1RDlpe75weQS','LAWYER','ACTIVE',NULL,NULL,NULL,NULL,'2026-11-29 00:35:24.247','2026-11-29 00:35:24.247','Heba Lotfy'),(150,'karim.zaki@lawpulse.test','+20 1018997801','$2b$10$ewHAnnS5/3xoxpDzmAqyu.yfgM2oEc7Qs0YQsy2Hv1RDlpe75weQS','LAWYER','ACTIVE',NULL,NULL,NULL,NULL,'2026-11-29 00:35:24.254','2026-11-29 00:35:24.254','Karim Zaki'),(151,'nada.soliman@lawpulse.test','+20 1087670318','$2b$10$ewHAnnS5/3xoxpDzmAqyu.yfgM2oEc7Qs0YQsy2Hv1RDlpe75weQS','LAWYER','ACTIVE',NULL,NULL,NULL,NULL,'2026-11-29 00:35:24.260','2026-11-29 00:35:24.260','Nada Soliman'),(152,'sherif.mahmoud@lawpulse.test','+20 1018132069','$2b$10$ewHAnnS5/3xoxpDzmAqyu.yfgM2oEc7Qs0YQsy2Hv1RDlpe75weQS','LAWYER','ACTIVE',NULL,NULL,NULL,NULL,'2026-11-29 00:35:24.265','2026-11-29 00:35:24.265','Sherif Mahmoud'),(153,'yasmin.adel@lawpulse.test','+20 1058696644','$2b$10$ewHAnnS5/3xoxpDzmAqyu.yfgM2oEc7Qs0YQsy2Hv1RDlpe75weQS','LAWYER','ACTIVE',NULL,NULL,NULL,NULL,'2026-11-29 00:35:24.271','2026-11-29 00:35:24.271','Yasmin Adel'),(154,'hossam.eldin@lawpulse.test','+20 1085392895','$2b$10$ewHAnnS5/3xoxpDzmAqyu.yfgM2oEc7Qs0YQsy2Hv1RDlpe75weQS','LAWYER','ACTIVE',NULL,NULL,NULL,NULL,'2026-11-29 00:35:24.277','2026-11-29 00:35:24.277','Hossam Eldin'),(155,'mai.ibrahim@lawpulse.test','+20 1031544032','$2b$10$ewHAnnS5/3xoxpDzmAqyu.yfgM2oEc7Qs0YQsy2Hv1RDlpe75weQS','LAWYER','ACTIVE',NULL,NULL,NULL,NULL,'2026-11-29 00:35:24.283','2026-11-29 00:35:24.283','Mai Ibrahim'),(156,'tarek.nour@lawpulse.test','+20 1096836109','$2b$10$ewHAnnS5/3xoxpDzmAqyu.yfgM2oEc7Qs0YQsy2Hv1RDlpe75weQS','LAWYER','ACTIVE',NULL,NULL,NULL,NULL,'2026-11-29 00:35:24.290','2026-11-29 00:35:24.290','Tarek Nour'),(157,'reem.kamal@lawpulse.test','+20 1024360770','$2b$10$ewHAnnS5/3xoxpDzmAqyu.yfgM2oEc7Qs0YQsy2Hv1RDlpe75weQS','LAWYER','ACTIVE',NULL,NULL,NULL,NULL,'2026-11-29 00:35:24.296','2026-11-29 00:35:24.296','Reem Kamal'),(158,'walid.saad@lawpulse.test','+20 1041309752','$2b$10$ewHAnnS5/3xoxpDzmAqyu.yfgM2oEc7Qs0YQsy2Hv1RDlpe75weQS','LAWYER','ACTIVE',NULL,NULL,NULL,NULL,'2026-11-29 00:35:24.302','2026-11-29 00:35:24.302','Walid Saad');
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `verification_documents`
--

DROP TABLE IF EXISTS `verification_documents`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `verification_documents` (
  `id` int NOT NULL AUTO_INCREMENT,
  `lawyerId` int NOT NULL,
  `type` enum('BAR_CARD','NATIONAL_ID','OTHER') COLLATE utf8mb4_unicode_ci NOT NULL,
  `originalName` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `storageKey` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `mimeType` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `sizeBytes` int unsigned NOT NULL,
  `sha256` char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `uploadedAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `verification_documents_storageKey_key` (`storageKey`),
  KEY `verification_documents_lawyerId_idx` (`lawyerId`),
  CONSTRAINT `verification_documents_lawyerId_fkey` FOREIGN KEY (`lawyerId`) REFERENCES `lawyer_profiles` (`userId`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `verification_documents`
--

LOCK TABLES `verification_documents` WRITE;
/*!40000 ALTER TABLE `verification_documents` DISABLE KEYS */;
/*!40000 ALTER TABLE `verification_documents` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `webhook_events`
--

DROP TABLE IF EXISTS `webhook_events`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `webhook_events` (
  `id` int NOT NULL AUTO_INCREMENT,
  `provider` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `eventId` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `type` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `payload` json NOT NULL,
  `processedAt` datetime(3) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `webhook_events_provider_eventId_key` (`provider`,`eventId`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `webhook_events`
--

LOCK TABLES `webhook_events` WRITE;
/*!40000 ALTER TABLE `webhook_events` DISABLE KEYS */;
/*!40000 ALTER TABLE `webhook_events` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping routines for database 'law_pulse_v2'
--
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-11-29  4:31:33
