// Which real capture (see public/captures/manifest.json) plays which part. Edit here to recast a shot.
export const SH = {
  homeFull: 'pub_index_d_dark_full', coursesFull: 'pub_courses_d_dark_full', teachersFull: 'pub_teachers_d_dark_full',
  homeTop: 'pub_index_d_dark_01', coursesTop: 'pub_courses_d_dark_01', teachersTop: 'pub_teachers_d_dark_01',
  homeMobile: 'pub_index_m_dark_full', coursesMobile: 'pub_courses_m_dark_03',
  inst: {piano: 'inst_piano_d', violin: 'inst_violin_d', tar: 'inst_tar_d', ney: 'inst_ney_d', santoor: 'inst_santoor_d'} as Record<string, string>,
  instMobile: ['inst_piano_m', 'courses_m', 'register_m'],
  guide: ['guide_m_1', 'guide_m_2', 'guide_m_3', 'guide_m_4'],
  studentChat: ['st_chat_1', 'st_chat_2'], teacherChat: ['te_chat_1'], adminChat: ['ad_chat_1'],
  vSite: ['pub_index_m_dark_01', 'pub_courses_m_dark_03', 'pub_teachers_m_dark_02'], vChat: ['guide_m_1', 'guide_m_2', 'guide_m_3', 'guide_m_4', 'guide_m_5'],
  eco: {
    student: ['st_dash', 'st_tuition', 'st_practice'], teacher: ['te_dash', 'te_attendance', 'te_earnings'],
    secretary: ['se_dash', 'se_schedule', 'se_enroll'], admin: ['ad_dash', 'ad_finance', 'ad_requests'],
  } as Record<string, string[]>,
};
