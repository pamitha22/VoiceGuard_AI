import { int, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export const voiceAnalyses = mysqlTable("voiceAnalyses", {
  id: int("id").autoincrement().primaryKey(),
  source: mysqlEnum("source", ["live", "upload", "demo"]).notNull(),
  fileName: varchar("fileName", { length: 255 }),
  authenticity: varchar("authenticity", { length: 80 }).notNull(),
  aiProbability: int("aiProbability").notNull(),
  humanProbability: int("humanProbability").notNull(),
  riskLevel: mysqlEnum("riskLevel", ["LOW", "MEDIUM", "HIGH"]).notNull(),
  scamRisk: mysqlEnum("scamRisk", ["CLEAR", "WATCH", "HIGH"]).notNull(),
  durationMs: int("durationMs").notNull(),
  sampleRate: int("sampleRate").notNull(),
  features: text("features").notNull(),
  suspicious: text("suspicious").notNull(),
  explanation: text("explanation").notNull(),
  safetyAction: text("safetyAction").notNull(),
  transcript: text("transcript"),
  modelMode: varchar("modelMode", { length: 80 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type VoiceAnalysis = typeof voiceAnalyses.$inferSelect;
export type InsertVoiceAnalysis = typeof voiceAnalyses.$inferInsert;
