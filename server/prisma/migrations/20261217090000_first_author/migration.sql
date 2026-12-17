ALTER TABLE "User" RENAME TO "Author";
ALTER TABLE "Author" RENAME CONSTRAINT "User_pkey" TO "Author_pkey";
ALTER SEQUENCE "User_id_seq" RENAME TO "Author_id_seq";
ALTER INDEX "User_email_key" RENAME TO "Author_email_key";

ALTER TABLE "Author"
    ALTER COLUMN "name" TYPE VARCHAR(50),
    ALTER COLUMN "name" SET NOT NULL,
    ADD COLUMN "passwordHash" TEXT NOT NULL,
    ADD COLUMN "tokenVersion" INTEGER NOT NULL DEFAULT 0;
