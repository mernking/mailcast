import { postgresSchema } from "./drizzle-schema";
export const {
  senderAccount, contact, campaign, unsubscribeRecord, campaignRecipient, form,
  formSubmission, contactGroup, contactGroupAssignment, workflow,
  automationEnrollment, setting, trackingToken, trackingOpen, trackingEvent,
  emailTemplate, adminUser, adminSession, apiToken,
} = postgresSchema;
