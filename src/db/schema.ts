import { relations } from "drizzle-orm";
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const studySessions = pgTable("study_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  subject: text("subject").notNull().default("General study"),
  studyMode: text("study_mode").notNull().default("practice"),
  honorConfirmed: boolean("honor_confirmed").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const studyQuestions = pgTable("study_questions", {
  id: uuid("id").primaryKey().defaultRandom(),
  sessionId: uuid("session_id")
    .notNull()
    .references(() => studySessions.id, { onDelete: "cascade" }),
  prompt: text("prompt").notNull(),
  questionType: text("question_type").notNull().default("auto"),
  detectedType: text("detected_type").notNull().default("short-answer"),
  choices: jsonb("choices").$type<string[]>().notNull().default([]),
  imageData: text("image_data"),
  answer: text("answer").notNull(),
  explanation: text("explanation").notNull(),
  steps: jsonb("steps").$type<string[]>().notNull().default([]),
  diagramPoints: jsonb("diagram_points").$type<
    Array<{ x: number; y: number; label?: string }>
  >(),
  sources: jsonb("sources").$type<Array<{ title: string; url: string; publisher?: string }>>(),
  engine: text("engine").notNull().default("local-study-engine"),
  confidence: integer("confidence").notNull().default(60),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const studySessionsRelations = relations(studySessions, ({ many }) => ({
  questions: many(studyQuestions),
}));

export const studyQuestionsRelations = relations(studyQuestions, ({ one }) => ({
  session: one(studySessions, {
    fields: [studyQuestions.sessionId],
    references: [studySessions.id],
  }),
}));

export type StudySession = typeof studySessions.$inferSelect;
export type NewStudySession = typeof studySessions.$inferInsert;
export type StudyQuestion = typeof studyQuestions.$inferSelect;
export type NewStudyQuestion = typeof studyQuestions.$inferInsert;
