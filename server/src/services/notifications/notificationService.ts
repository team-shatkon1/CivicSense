import type { Types } from 'mongoose';
import nodemailer from 'nodemailer';
import { Notification, User } from '../../models/index.js';
import { emitToStaff, emitToUser } from '../../sockets/index.js';
import { env } from '../../config/env.js';

let mailer: nodemailer.Transporter | null = null;
if (env.smtp.host && env.smtp.user && env.smtp.pass) {
  mailer = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.port === 465,
    auth: { user: env.smtp.user, pass: env.smtp.pass },
  });
}

export interface CreateNotificationInput {
  recipientId: Types.ObjectId | string;
  type:
    | 'issue_created'
    | 'issue_assigned'
    | 'status_updated'
    | 'critical_alert'
    | 'priority_changed'
    | 'verification_submitted'
    | 'verification_decision'
    | 'issue_reopened'
    | 'sla_warning'
    | 'preventive_task'
    | 'support_added';
  title: string;
  message: string;
  issueId?: Types.ObjectId | string;
  complaintId?: string;
  link?: string;
  severity?: 'info' | 'warning' | 'critical' | 'success';
  sendEmail?: boolean;
}

export async function notifyUser(input: CreateNotificationInput) {
  const doc = await Notification.create({
    recipientId: input.recipientId,
    type: input.type,
    title: input.title,
    message: input.message,
    issueId: input.issueId,
    complaintId: input.complaintId,
    link: input.link,
    severity: input.severity ?? 'info',
  });

  emitToUser(String(input.recipientId), 'notification:new', {
    _id: doc._id,
    type: doc.type,
    title: doc.title,
    message: doc.message,
    issueId: doc.issueId,
    complaintId: doc.complaintId,
    link: doc.link,
    severity: doc.severity,
    isRead: false,
    createdAt: doc.createdAt,
  });

  if (input.sendEmail && mailer) {
    try {
      const user = await User.findById(input.recipientId).select('email name');
      if (user?.email) {
        await mailer.sendMail({
          from: env.smtp.from,
          to: user.email,
          subject: `[CivicSense] ${input.title}`,
          text: `${input.message}\n\nView in CivicSense: ${env.clientUrl}${input.link ?? '/'}`,
        });
      }
    } catch {
      // Non-fatal email failure
    }
  }

  return doc;
}

export async function notifyOfficersAndAdmins(
  input: Omit<CreateNotificationInput, 'recipientId'>
) {
  const staff = await User.find({
    role: { $in: ['officer', 'admin'] },
    isActive: true,
  }).select('_id');

  if (staff.length === 0) return [];

  const docs = await Notification.insertMany(
    staff.map((u) => ({
      recipientId: u._id,
      type: input.type,
      title: input.title,
      message: input.message,
      issueId: input.issueId,
      complaintId: input.complaintId,
      link: input.link,
      severity: input.severity ?? 'info',
    }))
  );

  emitToStaff('notification:new', {
    type: input.type,
    title: input.title,
    message: input.message,
    issueId: input.issueId,
    complaintId: input.complaintId,
    link: input.link,
    severity: input.severity ?? 'info',
    isRead: false,
    createdAt: new Date().toISOString(),
  });

  return docs;
}
