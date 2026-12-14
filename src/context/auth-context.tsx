"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import { User } from "@supabase/supabase-js";
import { supabase, isSupabaseConfigured } from "@/lib/supabase/client";
import {
  AcademicYear,
  Classroom,
  DEFAULT_ACADEMIC_YEAR,
  FALLBACK_TEACHERS_ROSTER,
  Profile,
  TeacherRoster,
  UserRole,
} from "@/types/database";

const FALLBACK_CLASSROOMS: Classroom[] = [
  {
    id: "20000000-0000-0000-2569-000000000101",
    academic_year_id: DEFAULT_ACADEMIC_YEAR.id,
    grade_level: "ประถมศึกษาปีที่ 1",
    room_number: "1",
    homeroom_teacher_1_name: "นางสาวณิชนันทน์ การบุญ",
    homeroom_teacher_2_name: null,
  },
  {
    id: "20000000-0000-0000-2569-000000000201",
    academic_year_id: DEFAULT_ACADEMIC_YEAR.id,
    grade_level: "ประถมศึกษาปีที่ 2",
    room_number: "1",
    homeroom_teacher_1_name: "นางสาวกชกร อรัญวัชน์",
    homeroom_teacher_2_name: null,
  },
  {
    id: "20000000-0000-0000-2569-000000000301",
    academic_year_id: DEFAULT_ACADEMIC_YEAR.id,
    grade_level: "ประถมศึกษาปีที่ 3",
    room_number: "1",
    homeroom_teacher_1_name: "นางสาวรักชนก โสภักต์",
    homeroom_teacher_2_name: null,
  },
  {
    id: "20000000-0000-0000-2569-000000000401",
    academic_year_id: DEFAULT_ACADEMIC_YEAR.id,
    grade_level: "ประถมศึกษาปีที่ 4",
    room_number: "1",
    homeroom_teacher_1_name: "นางสาวมณีมัญชุ์ ศาสตร์ทรัพย์",
    homeroom_teacher_2_name: null,
  },
  {
    id: "20000000-0000-0000-2569-000000000501",
    academic_year_id: DEFAULT_ACADEMIC_YEAR.id,
    grade_level: "ประถมศึกษาปีที่ 5",
    room_number: "1",
    homeroom_teacher_1_name: "นายณัฐวุฒิ คำจันทร์",
    homeroom_teacher_2_name: null,
  },
  {
    id: "20000000-0000-0000-2569-000000000601",
    academic_year_id: DEFAULT_ACADEMIC_YEAR.id,
    grade_level: "ประถมศึกษาปีที่ 6",
    room_number: "1",
    homeroom_teacher_1_name: "นางสาวชมพูนุท บุญอากาศ",
    homeroom_teacher_2_name: "นางสาวจันทนิภา เขียวละลิ้ม",
  },
];

function normalizeThaiPersonName(name: string | null | undefined): string {
  return (name || "")
    .replace(/^(นางสาว|นาง|นาย|ผอ\.|ครู)/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isSameTeacherName(
  a: string | null | undefined,
  b: string | null | undefined
): boolean {
  const na = normalizeThaiPersonName(a);
  const nb = normalizeThaiPersonName(b);
  if (!na || !nb) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}

function translateAuthError(message: string): string {
  const msg = (message || "").toLowerCase();
  if (msg.includes("email not confirmed")) {
    return "บัญชีนี้ยังไม่ได้รับการยืนยันอีเมล — กรุณากดปุ่ม 'คัดลอกโค้ด SQL' ด้านบนไป Run ใน Supabase SQL Editor เพื่อเปิดระบบ Auto-Confirm ทันที";
  }
  if (msg.includes("invalid login credentials")) {
    return "อีเมลหรือรหัสผ่านไม่ถูกต้อง (หากยังไม่เคยสมัคร กรุณาเลือกแท็บ 'ลงทะเบียนครู/บุคลากร')";
  }
  if (msg.includes("user already registered")) {
    return "อีเมลนี้ได้ลงทะเบียนไว้แล้ว กรุณาเข้าสู่ระบบด้วยรหัสผ่านเดิม หรือใช้เมนู 'ลืมรหัสผ่าน?'";
  }
  if (msg.includes("password should be at least")) {
    return "รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร";
  }
  return message || "เกิดข้อผิดพลาดในการดำเนินการ";
}

interface AuthContextType {
  user: User | null;
  profile: Profile | null;
  teacher: TeacherRoster | null;
  teachersRoster: TeacherRoster[];
  academicYears: AcademicYear[];
  activeYear: AcademicYear;
  allClassrooms: Classroom[];
  classrooms: Classroom[];
  selectedClassroomId: string;
  selectedClassroom: Classroom | null;
  setSelectedClassroomId: (id: string) => void;
  isLoading: boolean;
  isManager: boolean; // admin | director | academic_head
  isConfigured: boolean;
  isSchemaReady: boolean;
  checkSchema: () => Promise<void>;
  refreshAcademicContext: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (
    email: string,
    password: string,
    fullName: string,
    role: UserRole,
    teacherId?: string,
    teacherName?: string
  ) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [teacher, setTeacher] = useState<TeacherRoster | null>(null);
  const [teachersRoster, setTeachersRoster] = useState<TeacherRoster[]>(
    FALLBACK_TEACHERS_ROSTER
  );
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([
    DEFAULT_ACADEMIC_YEAR,
  ]);
  const [activeYear, setActiveYear] = useState<AcademicYear>(
    DEFAULT_ACADEMIC_YEAR
  );
  const [allClassrooms, setAllClassrooms] = useState<Classroom[]>(
    FALLBACK_CLASSROOMS
  );
  const [selectedClassroomId, setSelectedClassroomIdState] = useState<string>(
    "20000000-0000-0000-2569-000000000601"
  );
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSchemaReady, setIsSchemaReady] = useState<boolean>(true);
  const lastFetchedUidRef = React.useRef<string | null>(null);

  const isConfigured = isSupabaseConfigured();

  const setSelectedClassroomId = useCallback((id: string) => {
    setSelectedClassroomIdState(id);
    if (typeof window !== "undefined" && id) {
      window.localStorage.setItem("pp5_selected_classroom_id", id);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem("pp5_selected_classroom_id");
      if (saved) setSelectedClassroomIdState(saved);
    }
  }, []);

  const checkSchema = useCallback(async () => {
    if (!isConfigured) {
      setIsSchemaReady(false);
      return;
    }
    try {
      const { error } = await supabase
        .from("academic_years")
        .select("id")
        .limit(1);
      if (
        error &&
        (error.code === "42P01" ||
          error.code === "PGRST205" ||
          error.message?.includes("does not exist"))
      ) {
        setIsSchemaReady(false);
      } else {
        setIsSchemaReady(true);
      }
    } catch {
      // Ignore transient network errors
    }
  }, [isConfigured]);

  const refreshAcademicContext = useCallback(async () => {
    if (!isConfigured) return;

    try {
      const [yearsRes, teachersRes] = await Promise.all([
        supabase
          .from("academic_years")
          .select("*")
          .order("year_be", { ascending: false }),
        supabase
          .from("teachers")
          .select("*")
          .eq("is_active", true)
          .order("display_order", { ascending: true }),
      ]);

      if (
        yearsRes.error &&
        (yearsRes.error.code === "42P01" ||
          yearsRes.error.code === "PGRST205" ||
          yearsRes.error.message?.includes("does not exist"))
      ) {
        setIsSchemaReady(false);
        return;
      }
      setIsSchemaReady(true);

      if (!teachersRes.error && teachersRes.data && teachersRes.data.length > 0) {
        setTeachersRoster(teachersRes.data as TeacherRoster[]);
      }

      if (!yearsRes.error && yearsRes.data && yearsRes.data.length > 0) {
        const years = yearsRes.data as AcademicYear[];
        setAcademicYears(years);
        const currentActive =
          years.find((y) => y.is_active) || years[0] || DEFAULT_ACADEMIC_YEAR;
        setActiveYear(currentActive);

        const { data: roomsData, error: roomsErr } = await supabase
          .from("classrooms")
          .select("*")
          .eq("academic_year_id", currentActive.id)
          .order("grade_level", { ascending: true })
          .order("room_number", { ascending: true });

        if (!roomsErr && roomsData) {
          const rooms = roomsData as Classroom[];
          setAllClassrooms(rooms);
          if (rooms.length === 0) {
            setSelectedClassroomIdState("");
          }
        }
      }
    } catch (err) {
      console.error("Failed loading academic context:", err);
    }
  }, [isConfigured]);

  const fetchProfileAndTeacher = useCallback(
    async (currentUser: User, force = false) => {
      if (!force && lastFetchedUidRef.current === currentUser.id) return;
      lastFetchedUidRef.current = currentUser.id;
      try {
        const [{ data: profileData }, { data: allTeachersData }] =
          await Promise.all([
            supabase
              .from("profiles")
              .select("*")
              .eq("id", currentUser.id)
              .maybeSingle(),
            supabase.from("teachers").select("*").eq("is_active", true),
          ]);

        const roster = (allTeachersData || FALLBACK_TEACHERS_ROSTER) as TeacherRoster[];

        const findMatchingTeacher = (
          teacherId?: string | null,
          nameCandidate?: string | null
        ): TeacherRoster | null => {
          if (teacherId) {
            const byId = roster.find((t) => t.id === teacherId);
            if (byId) return byId;
          }
          if (nameCandidate) {
            const byName = roster.find(
              (t) =>
                isSameTeacherName(t.name, nameCandidate) ||
                isSameTeacherName(t.short_name, nameCandidate)
            );
            if (byName) return byName;
          }
          return null;
        };

        // Also check PONGRAD-PLAN's public.profiles if pp5.profiles is missing or unlinked
        type PublicProfileRow = {
          full_name?: string | null;
          role?: string | null;
          teacher_id?: string | null;
          teacher_name?: string | null;
        };
        let publicProfile: PublicProfileRow | null = null;

        const existingProfile = profileData as Profile | null;
        if (!existingProfile || !existingProfile.teacher_id) {
          try {
            const { data: pubProf } = await supabase
              .schema("public")
              .from("profiles")
              .select("*")
              .eq("id", currentUser.id)
              .maybeSingle();
            if (pubProf) {
              publicProfile = pubProf as PublicProfileRow;
            }
          } catch {
            // public.profiles may not exist or be restricted; safe to ignore
          }
        }

        const pubData = publicProfile as PublicProfileRow | null;
        const meta = (currentUser.user_metadata || {}) as Record<string, unknown>;
        const candidateTeacherId =
          existingProfile?.teacher_id ||
          pubData?.teacher_id ||
          (typeof meta.teacher_id === "string" ? meta.teacher_id.trim() : null);

        const candidateName =
          (existingProfile?.full_name &&
          !existingProfile.full_name.includes("@")
            ? existingProfile.full_name
            : null) ||
          pubData?.full_name ||
          pubData?.teacher_name ||
          (typeof meta.teacher_name === "string" && meta.teacher_name.trim()
            ? meta.teacher_name.trim()
            : null) ||
          (typeof meta.full_name === "string" && meta.full_name.trim()
            ? meta.full_name.trim()
            : null);

        const matchedTeacher = findMatchingTeacher(
          candidateTeacherId,
          candidateName
        );

        const resolvedRole: UserRole =
          matchedTeacher?.default_role ||
          existingProfile?.role ||
          (pubData?.role === "admin" ||
          pubData?.role === "director" ||
          pubData?.role === "academic_head" ||
          pubData?.role === "teacher"
            ? (pubData.role as UserRole)
            : meta.role === "admin" ||
                meta.role === "director" ||
                meta.role === "academic_head" ||
                meta.role === "teacher"
              ? meta.role
              : "teacher");

        const resolvedName =
          matchedTeacher?.name ||
          candidateName ||
          currentUser.email ||
          "ผู้ใช้งาน";

        // Sync or update pp5.profiles if missing or newly matched to a teacher
        if (
          !existingProfile ||
          (matchedTeacher && existingProfile.teacher_id !== matchedTeacher.id)
        ) {
          const { data: syncedProfile } = await supabase
            .from("profiles")
            .upsert(
              {
                id: currentUser.id,
                full_name: resolvedName,
                role: resolvedRole,
                email: currentUser.email ?? null,
                teacher_id: matchedTeacher?.id ?? existingProfile?.teacher_id ?? null,
              },
              { onConflict: "id" }
            )
            .select("*")
            .maybeSingle();

          setProfile(
            (syncedProfile as Profile) || {
              id: currentUser.id,
              full_name: resolvedName,
              role: resolvedRole,
              email: currentUser.email ?? null,
              teacher_id: matchedTeacher?.id ?? null,
              created_at: new Date().toISOString(),
            }
          );
        } else {
          setProfile(existingProfile);
        }

        if (matchedTeacher) {
          setTeacher(matchedTeacher);
        }
      } catch (err) {
        lastFetchedUidRef.current = null;
        console.error("Error fetching profile:", err);
      }
    },
    []
  );

  useEffect(() => {
    if (!isConfigured) {
      setIsLoading(false);
      setIsSchemaReady(false);
      return;
    }

    refreshAcademicContext();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchProfileAndTeacher(session.user).finally(() => setIsLoading(false));
      } else {
        lastFetchedUidRef.current = null;
        setProfile(null);
        setTeacher(null);
        setIsLoading(false);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [isConfigured, refreshAcademicContext, fetchProfileAndTeacher]);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      return { error: new Error(translateAuthError(error.message)) };
    }
    return { error: null };
  };

  const signUp = async (
    email: string,
    password: string,
    fullName: string,
    role: UserRole,
    teacherId?: string,
    teacherName?: string
  ) => {
    const cleanEmail = email.trim().toLowerCase();
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: {
          full_name: fullName.trim(),
          role,
          teacher_id: teacherId || null,
          teacher_name: teacherName || fullName.trim(),
        },
      },
    });

    if (error) {
      return { error: new Error(translateAuthError(error.message)) };
    }

    if (data.user && !data.session) {
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (signInErr) {
        return { error: new Error(translateAuthError(signInErr.message)) };
      }
    }

    return { error: null };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
    setTeacher(null);
    if (typeof window !== "undefined") {
      window.localStorage.removeItem("pp5_selected_classroom_id");
    }
  };

  const isManager =
    profile?.role === "admin" ||
    profile?.role === "director" ||
    profile?.role === "academic_head" ||
    !isConfigured;

  const currentTeacherName = (teacher?.name || profile?.full_name || "").trim();

  // แยกห้องเรียนของใครของมัน: ผู้บริหาร/ฝ่ายวิชาการเห็นทุกชั้น, ครูประจำชั้นเห็นเฉพาะชั้นประจำชั้นของตัวเองเท่านั้น
  const classrooms = React.useMemo(() => {
    if (isManager || !user) return allClassrooms;
    if (!currentTeacherName) return [];
    return allClassrooms.filter(
      (r) =>
        isSameTeacherName(r.homeroom_teacher_1_name, currentTeacherName) ||
        isSameTeacherName(r.homeroom_teacher_2_name, currentTeacherName)
    );
  }, [allClassrooms, isManager, user, currentTeacherName]);

  // Auto-select the teacher's own classroom when their scoped classrooms change
  useEffect(() => {
    if (classrooms.length === 0) {
      setSelectedClassroomIdState("");
      return;
    }
    if (!classrooms.some((c) => c.id === selectedClassroomId)) {
      const ownRoom = currentTeacherName
        ? classrooms.find(
            (r) =>
              isSameTeacherName(r.homeroom_teacher_1_name, currentTeacherName) ||
              isSameTeacherName(r.homeroom_teacher_2_name, currentTeacherName)
          )
        : null;
      const nextId = ownRoom ? ownRoom.id : classrooms[0].id;
      setSelectedClassroomIdState(nextId);
    }
  }, [classrooms, selectedClassroomId, currentTeacherName]);

  const selectedClassroom =
    classrooms.find((c) => c.id === selectedClassroomId) ||
    classrooms[0] ||
    null;

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        teacher,
        teachersRoster,
        academicYears,
        activeYear,
        allClassrooms,
        classrooms,
        selectedClassroomId: selectedClassroom?.id || "",
        selectedClassroom,
        setSelectedClassroomId,
        isLoading,
        isManager,
        isConfigured,
        isSchemaReady,
        checkSchema,
        refreshAcademicContext,
        signIn,
        signUp,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
