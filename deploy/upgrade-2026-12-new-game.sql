-- Upgrade of an existing database to the new game (December 2026).
--
-- Run it once, in phpMyAdmin (SQL tab) or with the mariadb client, on the
-- share_your_quizz database, after stopping the old backend and before
-- starting the new one. It can be run again safely: every step checks
-- what already exists.
--
-- Production runs with DB_SYNCHRONIZE=false, so the backend never changes
-- the tables by itself: this script does it.

-- 1. Check: no duplicate usernames or e-mails (must return no rows).
--    If it returns rows, stop and sort out those accounts first.
SELECT u.username AS duplicate, COUNT(*) AS nb FROM `user` u GROUP BY u.username HAVING COUNT(*) > 1;
SELECT u.email AS duplicate, COUNT(*) AS nb FROM `user` u GROUP BY u.email HAVING COUNT(*) > 1;

-- 2. Accounts: one username and one e-mail per account.
ALTER TABLE `user`
  ADD UNIQUE INDEX IF NOT EXISTS `UQ_user_username` (`username`),
  ADD UNIQUE INDEX IF NOT EXISTS `UQ_user_email` (`email`);

-- 3. Questions: the two media options, off by default.
ALTER TABLE `question`
  ADD COLUMN IF NOT EXISTS `listen_first` tinyint(4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS `progressive_image` tinyint(4) NOT NULL DEFAULT 0;

-- 4. Leaderboards: a leaderboard belongs to a quizz...
CREATE TABLE IF NOT EXISTS `leaderboard` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(80) NOT NULL,
  `created_on` datetime(6) NOT NULL DEFAULT current_timestamp(6),
  `quizzId` int(11) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `FK_6d0caa8873ea1f521208cf89da1` (`quizzId`),
  CONSTRAINT `FK_6d0caa8873ea1f521208cf89da1` FOREIGN KEY (`quizzId`)
    REFERENCES `quizz` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- ...and holds one line per player of each game saved into it.
-- A pseudo can only appear once per quizz (UQ_leaderboard_entry_pseudo).
CREATE TABLE IF NOT EXISTS `leaderboard_entry` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `pseudo` varchar(20) NOT NULL,
  `pseudo_key` varchar(20) NOT NULL,
  `score` int(11) NOT NULL,
  `played_on` datetime NOT NULL,
  `session_id` int(11) DEFAULT NULL,
  `ip` varchar(45) NOT NULL DEFAULT '',
  `leaderboardId` int(11) NOT NULL,
  `quizzId` int(11) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UQ_leaderboard_entry_pseudo` (`quizzId`, `pseudo_key`),
  KEY `FK_747dfc8de16228a2d005c2e1d66` (`leaderboardId`),
  CONSTRAINT `FK_747dfc8de16228a2d005c2e1d66` FOREIGN KEY (`leaderboardId`)
    REFERENCES `leaderboard` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT `FK_f18b0c09344463d170002cbb393` FOREIGN KEY (`quizzId`)
    REFERENCES `quizz` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
