// Which real capture (see public/captures/manifest.json) plays which part. Edit here to recast a shot.
export const SH = {
  homeFull: 'pub_index_d_dark_full', coursesFull: 'pub_courses_d_dark_full', teachersFull: 'pub_teachers_d_dark_full',
  homeTop: 'pub_index_d_dark_01', coursesTop: 'pub_courses_d_dark_01', teachersTop: 'pub_teachers_d_dark_01',
  homeMobile: 'pub_index_m_dark_full', coursesMobile: 'pub_courses_m_dark_03',
  inst: {piano: 'pub_inst_piano_d_dark_01', violin: 'pub_inst_violin_d_dark_01', tar: 'pub_inst_tar_d_dark_02', ney: 'pub_inst_ney_d_dark_01', santoor: 'pub_inst_santoor_d_dark_03'} as Record<string, string>,
  instMobile: ['pub_schedule_m_dark_02', 'pub_inst_piano_m_dark_01', 'pub_courses_m_dark_03'],
  guide: ['guide_m_dark_01', 'guide_m_dark_03', 'guide_m_dark_04', 'guide_m_dark_22'],
  studentChat: ['chat_student_d_01', 'chat_student_d_02', 'chat_student_d_03', 'chat_student_d_05', 'chat_student_d_06'], teacherChat: ['chat_teacher_d_01', 'chat_teacher_d_09'], adminChat: ['chat_admin_d_01', 'chat_admin_d_03'],
  chatRect: [2530, 38, 1272, 2083] as [number, number, number, number],
  vSite: ['pub_index_m_dark_01', 'pub_courses_m_dark_03', 'pub_teachers_m_dark_02'], vChat: ['guide_m_dark_03', 'guide_m_dark_04', 'guide_m_dark_22', 'chat_student_m_02', 'chat_student_m_03'], vChatStory: ['chat_student_m_01', 'chat_student_m_02', 'chat_student_m_03'],
  eco: {
    student: ['portal_student_portal_d', 'portal_student_monthly_d', 'portal_student_journey_d'],
    teacher: ['portal_teacher_schedule_d', 'portal_teacher_teachers_d', 'portal_teacher_journey_d'],
    secretary: ['portal_secretary_students_d', 'portal_secretary_schedule_d', 'portal_secretary_requests_d'],
    admin: ['portal_admin_dashboard_d', 'portal_admin_enrollments_d', 'portal_admin_teachers_d'],
  } as Record<string, string[]>,
};
