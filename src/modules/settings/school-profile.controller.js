import { updateSchoolProfileSchema } from "./school-profile.validation.js";
import {
  deleteSchoolLogo,
  deleteSchoolBrandingImage,
  getSchoolProfile,
  updateSchoolProfile,
  uploadSchoolLogo,
  getSchoolBranding,
  uploadPrincipalSignature,
  uploadSchoolStamp,
} from "./school-profile.service.js";
import { ApiError } from "../../utils/apiError.js";

export async function getSchoolBrandingHandler(req, res) {
  const branding = await getSchoolBranding(req.user);

  res.json({
    success: true,
    message: "School branding fetched successfully",
    data: { branding },
  });
}
/* =========================================
   GET PROFILE
========================================= */
export async function getSchoolProfileHandler(req, res) {
  const profile = await getSchoolProfile(req.user);

  res.json({
    success: true,
    message: "School profile fetched successfully",
    data: {
      profile,
    },
  });
}

/* =========================================
   UPDATE PROFILE
========================================= */
export async function updateSchoolProfileHandler(req, res) {
  const parsed = updateSchoolProfileSchema.parse(req.body);

  const profile = await updateSchoolProfile(
    parsed,
    req.user
  );

  res.json({
    success: true,
    message: "School profile updated successfully",
    data: {
      profile,
    },
  });
}

/* =========================================
   UPLOAD LOGO
========================================= */
export async function uploadSchoolLogoHandler(
  req,
  res
) {
  if (!req.file) {
    throw new ApiError(
      400,
      "Logo file is required"
    );
  }

  const data =
    await uploadSchoolLogo(
      req.file,
      req.user
    );

  res.status(201).json({
    success: true,
    message:
      "School logo uploaded successfully",
    data,
  });
}

/* =========================================
   UPLOAD PRINCIPAL SIGNATURE
========================================= */
export async function uploadPrincipalSignatureHandler(req, res) {
  if (!req.file) {
    throw new ApiError(400, "Signature image is required");
  }

  const data = await uploadPrincipalSignature(req.file, req.user);

  res.status(201).json({
    success: true,
    message: "Principal signature uploaded successfully",
    data,
  });
}

/* =========================================
   UPLOAD SCHOOL STAMP
========================================= */
export async function uploadSchoolStampHandler(req, res) {
  if (!req.file) {
    throw new ApiError(400, "School stamp image is required");
  }

  const data = await uploadSchoolStamp(req.file, req.user);

  res.status(201).json({
    success: true,
    message: "School stamp uploaded successfully",
    data,
  });
}
/* =========================================
   DELETE LOGO
========================================= */
export async function deleteSchoolLogoHandler(
  req,
  res
) {
  const data = await deleteSchoolLogo(
    req.user
  );

  res.json({
    success: true,
    message:
      "School logo deleted successfully",
    data,
  });
}

export async function deletePrincipalSignatureHandler(req, res) {
  const data = await deleteSchoolBrandingImage(req.user, "signature");
  res.json({ success: true, message: "Principal signature removed successfully", data });
}

export async function deleteSchoolStampHandler(req, res) {
  const data = await deleteSchoolBrandingImage(req.user, "stamp");
  res.json({ success: true, message: "School stamp removed successfully", data });
}
