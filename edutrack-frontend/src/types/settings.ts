

export interface SchoolBrandColors {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  surface: string;
  text: string;
}

export interface SchoolProfile {
  _id?: string;

  schoolName: string;
  email: string;
  phone: string;
  address: string;
  principalName: string;

  motto?: string;
  principalSignature?: string;
  schoolStamp?: string;
  reportCardComments?: { teacher: string; principal: string };
  reportCardPositionDisplay?: "all" | "top5" | "top10" | "none";

  currentSession: string;
  currentTerm: string;

  logoUrl?: string;

  // Legacy primary color.
  themeColor?: string;

  // Complete school-specific brand palette.
  brandColors?: SchoolBrandColors;

  domain?: string;
  slug?: string;
  fullDomain?: string;
}

export interface SchoolProfileResponse {
  success: boolean;
  message: string;
  data: {
    profile: SchoolProfile;
  };
}

export interface SchoolProfileFormValues {
  schoolName: string;
  email: string;
  phone: string;
  address: string;
  principalName: string;

  motto: string;
  principalSignature?: string;
  schoolStamp?: string;

  currentSession: string;
  currentTerm: string;

  logoFile?: File;
  logoUrl?: string;

  principalSignatureFile?: File;
  schoolStampFile?: File;
  reportCardComments: { teacher: string; principal: string };
  reportCardPositionDisplay: "all" | "top5" | "top10" | "none";

  themeColor: string;
  brandColors: SchoolBrandColors;

  domain?: string;
}
