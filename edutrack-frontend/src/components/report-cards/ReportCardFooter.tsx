"use client";

import React from "react";
import { SchoolBranding } from "../../types/report-card";

type Props = { branding?: SchoolBranding };

export default function ReportCardFooter({ branding }: Props) {
  return (
    <div className="report-card-approval-footer">
      <div className="report-card-signature">
        {branding?.principalSignature ? <img src={branding.principalSignature} alt="Principal signature" /> : <div className="report-card-signature-space" />}
        <span>Principal</span>
      </div>
      <div className="report-card-school-seal">
        {branding?.schoolStamp ? <img src={branding.schoolStamp} alt="School stamp" /> : null}
      </div>
      <div className="report-card-signature">
        <div className="report-card-signature-space" />
        <span>Parent / Guardian</span>
      </div>
    </div>
  );
}
