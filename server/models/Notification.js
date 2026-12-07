import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User is required."],
      index: true,
    },
    type: {
      type: String,
      required: [true, "Type is required."],
      trim: true,
      maxlength: 64,
      default: "info",
    },
    title: {
      type: String,
      required: [true, "Title is required."],
      trim: true,
      maxlength: 200,
    },
    message: {
      type: String,
      required: [true, "Message is required."],
      trim: true,
      maxlength: 2000,
    },
    relatedItemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Item",
      default: null,
    },
    relatedClaimId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Claim",
      default: null,
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        delete ret._id;
        delete ret.id;
        return ret;
      },
    },
  },
);

notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, readAt: 1 });
notificationSchema.index({ relatedItemId: 1 });
notificationSchema.index({ relatedClaimId: 1 });

const Notification = mongoose.models.Notification ?? mongoose.model("Notification", notificationSchema);

export default Notification;
