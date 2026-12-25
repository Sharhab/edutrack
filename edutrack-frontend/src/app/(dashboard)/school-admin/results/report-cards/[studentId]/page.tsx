"use client";

import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useReportCard } from "../../../../../../hooks/useReportCard";
import { generateStudentPdf } from "../../../../../../lib/report-card/generateStudentPdf";
import ReportCardTemplate from "../../../../../../components/report-cards/ReportCardTemplate";
import DownloadPdfButton from "../../../../../../components/report-cards/DownloadpdfButton";
import PrintButton from "../../../../../../components/report-cards/PrintButton";
import { getSchoolProfile } from "../../../../../../lib/settings";
import type { SchoolProfile } from "../../../../../../types/settings";

export default function StudentReportCardPage() {
  const [schoolProfile, setSchoolProfile] = useState<SchoolProfile | null>(null);
  const params = useParams();
  const searchParams = useSearchParams();

  const studentId = params.studentId as string;

  const sessionId =
    searchParams.get("sessionId") || "";

  const termId =
    searchParams.get("termId") || "";

  const {
    loading,
    error,
    reportCard,
    reportCardAccess,
    fetchStudentReportCard,
  } = useReportCard();

  useEffect(() => {
    let active = true;
    void getSchoolProfile()
      .then((profile) => { if (active) setSchoolProfile(profile); })
      .catch((profileError) => console.error("Failed to load school branding:", profileError));
    return () => { active = false; };
  }, []);

  /* =====================================
     FETCH REPORT
  ===================================== */

  useEffect(() => {
    if (
      !studentId ||
      !sessionId ||
      !termId
    )
      return;

    fetchStudentReportCard(studentId, {
      sessionId,
      termId,
    });
  }, [
    studentId,
    sessionId,
    termId,
    fetchStudentReportCard,
  ]);

  /* =====================================
     PDF DOWNLOAD
  ===================================== */

  const handleDownloadPdf =
    async () => {
      if (!reportCard) return;

      const pdf =
        await generateStudentPdf({
          reportCard,
          branding: {
            schoolName: schoolProfile?.schoolName,
            schoolAddress: schoolProfile?.address,
            schoolPhone: schoolProfile?.phone,
            schoolEmail: schoolProfile?.email,
            schoolMotto: schoolProfile?.motto,
            schoolLogo: schoolProfile?.logoUrl,
            primaryColor: schoolProfile?.themeColor || "#12395B",
            principalSignature: schoolProfile?.principalSignature,
            schoolStamp: schoolProfile?.schoolStamp,
          },
        });

      pdf.save(
        `${reportCard.student.firstName}_${reportCard.student.lastName}_report_card.pdf`
      );
    };

  /* =====================================
     LOADING
  ===================================== */

  if (loading) {
    return (
      <div className="p-6">
        <div className="animate-pulse text-gray-500">
          Loading report card...
        </div>
      </div>
    );
  }

  /* =====================================
     ERROR
  ===================================== */

  if (error) {
    return (
      <div className="p-6 text-red-600">
        {error}
      </div>
    );
  }

  /* =====================================
     EMPTY
  ===================================== */

  if (!reportCard) {
    return (
      <div className="p-6 text-gray-500">
        No report card found
      </div>
    );
  }

  /* =====================================
     PAGE
  ===================================== */

  return (
    <div className="p-4 md:p-8 bg-gray-50 min-h-screen print:bg-white">

      <div className="flex justify-between items-center mb-4 print:hidden">
        <h1 className="text-xl font-bold">
          Student Report Card
        </h1>

        <div className="flex gap-2">
          {reportCardAccess.exportAllowed ? (
            <>
              <PrintButton />
              <DownloadPdfButton onClick={handleDownloadPdf} />
            </>
          ) : (
            <span className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              Preview only — pay for this term to print or download this report.
            </span>
          )}
        </div>
      </div>

      <ReportCardTemplate
        data={reportCard}
        schoolName={schoolProfile?.schoolName}
        schoolAddress={schoolProfile?.address}
        schoolPhone={schoolProfile?.phone}
        schoolEmail={schoolProfile?.email}
        schoolMotto={schoolProfile?.motto}
        schoolLogo={schoolProfile?.logoUrl}
        principalSignature={schoolProfile?.principalSignature}
        schoolStamp={schoolProfile?.schoolStamp}
        brandColor={schoolProfile?.themeColor || "#12395B"}
      />
    </div>
  );
}