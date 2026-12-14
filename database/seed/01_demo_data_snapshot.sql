-- =============================================================================
-- Mystery Shopper Management System - compact demonstration snapshot
-- File    : database/seed/01_demo_data_snapshot.sql
--
-- Data-only snapshot of the compact demonstration dataset:
--   2 brands, 3 branches, 5 employees, 5 shoppers, 7 criteria,
--   3 campaigns, 4 campaign branches, 11 campaign criteria,
--   5 assignments, 5 visits, 24 responses, 4 reviews, 3 shopper payments,
--   2 client invoices, 2 invoice items, 1 client payment, 1 allocation.
--
--   DEMONSTRATION DATA - NO AFFILIATION WITH THE LISTED BRANDS.
--
-- Covers the 17 business tables. The four authentication tables
-- (employee_accounts, sessions, password_reset_tokens, audit_logs) are never
-- seeded, dumped, or restored. The first 16 business tables are cleared so the
-- restore is a true reset; employees are kept because accounts reference them.
-- Existing accounts and audit history survive the restore.
--
-- Restore with:
--   cmd /c "mysql -u mystery_app -h 127.0.0.1 -p mystery_shopper_db < database\seed\01_demo_data_snapshot.sql"
--
-- See database/seed/README.md for the row counts and the compact timeline.
-- =============================================================================

SET FOREIGN_KEY_CHECKS=0;

-- Clear the previous demonstration business rows so the snapshot is a true reset.
-- Employee rows are not deleted: employee accounts and sessions must survive.
DELETE FROM `clientpaymentallocations`;
DELETE FROM `clientpayments`;
DELETE FROM `clientinvoiceitems`;
DELETE FROM `clientinvoices`;
DELETE FROM `payments`;
DELETE FROM `reportreviews`;
DELETE FROM `visitresponses`;
DELETE FROM `visits`;
DELETE FROM `assignments`;
DELETE FROM `campaigncriteria`;
DELETE FROM `campaignbranches`;
DELETE FROM `campaigns`;
DELETE FROM `branches`;
DELETE FROM `brands`;
DELETE FROM `shoppers`;
DELETE FROM `evaluationcriteria`;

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

REPLACE INTO `brands` (`brand_id`, `brand_name`, `industry_type`, `contact_name`, `contact_email`, `contact_phone`, `status`) VALUES (110,'B.TECH','Electronics & home appliance retail',NULL,NULL,NULL,'active'),(111,'Seoudi Supermarket','Supermarket & grocery retail',NULL,NULL,NULL,'active');

REPLACE INTO `branches` (`branch_id`, `brand_id`, `branch_name`, `city`, `address`, `status`) VALUES (113,110,'Hassan El Maamoun','Cairo','90 Hassan El Maamoun Street, Nasr City','active'),(114,110,'B.TECH X Grand Mall','Cairo','Grand Mall Building, Al-Lasilki Street, Maadi','active'),(115,111,'Nasr City','Cairo','8 Ismail El-Qabany Street, Nasr City','active');

REPLACE INTO `employees` (`employee_id`, `full_name`, `email`, `phone`, `role`, `status`) VALUES (1,'Mohamed Ismail','mohamed.ismail@demo-agency.test','+20 100 000 0011','admin','active'),(2,'Nour Alaa','nour.alaa@demo-agency.test','+20 100 000 0012','manager','active'),(3,'Ahmed Walid','ahmed.walid@demo-agency.test','+20 100 000 0013','reviewer','active'),(4,'Mohamed Ehab','mohamed.ehab@demo-agency.test','+20 100 000 0014','finance','active'),(5,'Mona Saleh','mona.saleh@demo-agency.test','+20 100 000 0015','campaign_manager','active');

REPLACE INTO `shoppers` (`shopper_id`, `full_name`, `phone`, `email`, `city`, `status`, `join_date`) VALUES (67,'Mohamed Ahmed','+20 100 000 0021','mohamed.ahmed@demo-shopper.test','Cairo','active','2026-03-12'),(68,'Ahmed Sobhy','+20 100 000 0022','ahmed.sobhy@demo-shopper.test','Giza','active','2026-04-02'),(69,'Kareem Ahmed','+20 100 000 0023','kareem.ahmed@demo-shopper.test','Cairo','active','2026-05-18'),(70,'Mahmoud Ezzat','+20 100 000 0024','mahmoud.ezzat@demo-shopper.test','Alexandria','active','2026-06-07'),(71,'Ahmed Mostafa','+20 100 000 0025','ahmed.mostafa@demo-shopper.test','Giza','active','2026-06-21');

REPLACE INTO `evaluationcriteria` (`criterion_id`, `criterion_name`, `description`, `response_type`, `max_score`, `status`) VALUES (17,'Staff product knowledge','Accuracy and depth of product information offered without prompting.','score',5.00,'active'),(18,'Customer assistance and attentiveness','How quickly and willingly staff offered help.','score',5.00,'active'),(19,'Shelf organization and merchandising','Ordering, facing and general presentation of shelves.','score',5.00,'active'),(20,'Price labelling accuracy','Presence and accuracy of shelf price labels against the till price.','score',5.00,'active'),(21,'Checkout waiting time','Time spent queuing before the transaction started.','score',5.00,'active'),(22,'Freshness and expiry check passed','Were displayed items within their freshness or expiry window?','yes_no',NULL,'active'),(23,'Overall experience notes','Narrative summary of the visit in the shopper own words.','text',NULL,'active');

REPLACE INTO `campaigns` (`campaign_id`, `brand_id`, `campaign_name`, `description`, `start_date`, `end_date`, `status`) VALUES (77,110,'Electronics Advisory and Product Knowledge Audit','Assessment of advisory quality in electronics stores: product knowledge, assistance, shelf presentation and freshness checks.','2026-12-01','2027-01-20','active'),(78,111,'Shelf, Pricing and Checkout Standards','Grocery retail standards: shelf organization, price labelling and checkout waiting time.','2026-12-01','2026-12-08','completed'),(79,110,'B.TECH Weekend Experience (planned)','Planned weekend peak-hour study. This campaign is intentionally still in draft.','2026-12-20','2026-12-27','draft');

REPLACE INTO `campaignbranches` (`campaign_branch_id`, `campaign_id`, `branch_id`, `planned_visit_count`, `scheduled_start_date`, `scheduled_end_date`) VALUES (75,77,113,2,'2026-12-01','2027-01-20'),(76,77,114,2,'2026-12-01','2027-01-20'),(77,78,115,2,'2026-12-01','2026-12-08'),(78,79,114,1,'2026-12-20','2026-12-27');

REPLACE INTO `campaigncriteria` (`campaign_criterion_id`, `campaign_id`, `criterion_id`, `weight`, `is_required`, `display_order`) VALUES (217,77,17,40.00,1,1),(218,77,18,30.00,1,2),(219,77,19,20.00,1,3),(220,77,22,10.00,1,4),(221,77,23,0.00,1,5),(222,78,19,40.00,1,1),(223,78,20,30.00,1,2),(224,78,21,30.00,1,3),(225,78,23,0.00,1,4),(226,79,17,50.00,1,1),(227,79,18,50.00,1,2);

REPLACE INTO `assignments` (`assignment_id`, `campaign_branch_id`, `shopper_id`, `assigned_date`, `deadline`, `fee_amount`, `status`) VALUES (65,75,67,'2026-12-01','2026-12-09',1200.00,'completed'),(66,76,68,'2026-12-01','2026-12-20',1200.00,'in_progress'),(67,77,69,'2026-12-01','2026-12-08',900.00,'completed'),(68,77,70,'2026-12-01','2026-12-09',900.00,'assigned'),(69,75,71,'2026-12-01','2026-12-10',1000.00,'completed');

REPLACE INTO `visits` (`visit_id`, `assignment_id`, `visit_number`, `visit_date`, `submitted_at`, `general_notes`) VALUES (95,65,1,'2026-12-02','2026-12-02 14:20:00','Weekday afternoon visit. Two staff on the appliance floor.'),(96,66,1,'2026-12-05','2026-12-05 16:25:00','First submission. Reviewer asked for more detail on the waiting time.'),(97,66,2,'2026-12-10','2026-12-10 11:00:00','Corrected follow-up submission with measured waiting time.'),(98,67,1,'2026-12-03','2026-12-03 18:40:00','Evening visit with moderate footfall.'),(99,69,1,'2026-12-04','2026-12-04 13:10:00','Short visit focused on product advice and shelf presentation.');

REPLACE INTO `visitresponses` (`response_id`, `visit_id`, `campaign_criterion_id`, `score`, `answer_value`, `comments`) VALUES (312,95,217,5.00,NULL,NULL),(313,95,218,4.00,NULL,NULL),(314,95,219,3.00,NULL,NULL),(315,95,220,NULL,'no',NULL),(316,95,221,NULL,'Well-organized visit. Staff explained the options clearly and the store was easy to navigate.',NULL),(317,96,217,3.00,NULL,NULL),(318,96,218,2.00,NULL,NULL),(319,96,219,4.00,NULL,NULL),(320,96,220,NULL,'no',NULL),(321,96,221,NULL,'Staff were helpful, but the waiting time was not measured during the first visit.',NULL),(322,97,217,3.00,NULL,NULL),(323,97,218,5.00,NULL,NULL),(324,97,219,4.00,NULL,NULL),(325,97,220,NULL,'no',NULL),(326,97,221,NULL,'Well-organized visit. Staff explained the options clearly and the store was easy to navigate.',NULL),(327,98,222,5.00,NULL,NULL),(328,98,223,4.00,NULL,NULL),(329,98,224,5.00,NULL,NULL),(330,98,225,NULL,'Well-organized visit. Staff explained the options clearly and the store was easy to navigate.',NULL),(331,99,217,4.00,NULL,NULL),(332,99,218,5.00,NULL,NULL),(333,99,219,4.00,NULL,NULL),(334,99,220,NULL,'no',NULL),(335,99,221,NULL,'Well-organized visit. Staff explained the options clearly and the store was easy to navigate.',NULL);

REPLACE INTO `reportreviews` (`review_id`, `visit_id`, `reviewer_id`, `reviewed_at`, `decision`, `feedback`, `review_round`) VALUES (121,95,3,'2026-12-03 09:10:00','approved','Complete and consistent report. Approved.',1),(122,96,3,'2026-12-06 10:00:00','correction_required','Waiting time is missing. Please record the actual minutes in a follow-up visit.',1),(123,98,3,'2026-12-04 10:20:00','approved','Clear evidence for shelf and pricing standards. Approved.',1),(124,99,3,'2026-12-05 09:00:00','approved','Approved. Product advice was documented well.',1);

REPLACE INTO `payments` (`payment_id`, `assignment_id`, `amount`, `payment_date`, `payment_method`, `payment_status`, `transaction_reference`) VALUES (93,65,1200.00,'2026-12-09 10:00:00','bank_transfer','paid','TRX-DEMO-1001'),(94,67,900.00,'2026-12-08 12:30:00','cash','paid','TRX-DEMO-1002'),(95,69,1000.00,NULL,NULL,'pending',NULL);

REPLACE INTO `clientinvoices` (`invoice_id`, `brand_id`, `invoice_number`, `issue_date`, `due_date`, `status`, `currency_code`, `notes`, `created_by`, `created_at`, `updated_at`) VALUES (83,110,'INV-2026-0001','2026-12-02','2027-01-01','issued','EGP','Electronics advisory programme, December cycle.',4,'2026-12-12 13:33:51','2026-12-12 13:33:51'),(84,111,'INV-2026-0002','2026-12-01','2026-12-15','issued','EGP','Grocery standards audit, billed per visit.',4,'2026-12-12 13:33:51','2026-12-12 13:33:51');

REPLACE INTO `clientinvoiceitems` (`invoice_item_id`, `invoice_id`, `campaign_id`, `description`, `pricing_type`, `quantity`, `unit_price`, `line_total`, `created_at`) VALUES (100,83,77,'Advisory audit - fixed campaign fee','fixed',1.00,4500.00,4500.00,'2026-12-12 13:33:51'),(101,84,78,'Mystery visits - shelf, pricing and checkout standards','per_visit',2.00,900.00,1800.00,'2026-12-12 13:33:51');

REPLACE INTO `clientpayments` (`client_payment_id`, `brand_id`, `payment_date`, `amount`, `payment_method`, `transaction_reference`, `notes`, `recorded_by`, `created_at`) VALUES (120,110,'2026-12-08',3000.00,'bank_transfer','TRX-CLIENT-2001','First installment against invoice INV-2026-0001.',4,'2026-12-12 13:33:51');

REPLACE INTO `clientpaymentallocations` (`allocation_id`, `client_payment_id`, `invoice_id`, `brand_id`, `allocated_amount`, `created_at`) VALUES (62,120,83,110,3000.00,'2026-12-12 13:33:51');
SET FOREIGN_KEY_CHECKS=1;
