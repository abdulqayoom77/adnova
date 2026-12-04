-- Runs once, when the postgres volume is first initialised.
-- Creates the isolated database used by integration tests.
CREATE DATABASE adnova_test OWNER adnova;
