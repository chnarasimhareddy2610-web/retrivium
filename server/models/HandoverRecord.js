import mongoose from "mongoose";

const handoverSchema = new mongoose.Schema(
  {
    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Item",
      required: [true, "Item is required."],
      index: true,
      unique: true,
    },
    claimId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Claim",
      default: null,
    },
    receiverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Receiver is required."],
      index: true,
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Performer is required."],
      index: true,
    },
    handedOverAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 500,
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

handoverSchema.index({ claimId: 1 });
handoverSchema.index({ receiverId: 1, createdAt: -1 });
handoverSchema.index({ performedBy: 1, createdAt: -1 });
handoverSchema.index({ createdAt: -1 });

const HandoverRecord = mongoose.models.HandoverRecord ?? mongoose.model("HandoverRecord", handoverSchema);

export default HandoverRecord;
