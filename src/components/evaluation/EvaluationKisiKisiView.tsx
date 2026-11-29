import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Loader2,
  Download,
  FileText,
  Plus,
  Trash2,
  Save,
  RotateCcw,
  CheckCircle2,
  ListOrdered,
  Layers,
  FolderTree,
  Upload,
  FileUp,
  Wand2,
  ClipboardEdit,
  X,
  AlertCircle,
} from 'lucide-react';
import mammoth from 'mammoth';
import {
  EvaluationBlueprint,
  EvaluationBlueprintItem,
  EvaluationMaterialSource,
  CognitiveLevel,
  QuestionForm,
  MultipleChoiceOptionsCount,
  EvaluationTopicItem,
  EvaluationDistributionConfig,
} from '../../types/evaluationTypes';
import {
  generateBlueprintWithAi,
  generateBlueprintFromExamFile,
} from '../../services/evaluation/evaluationAiService';
import {
  getCurriculumSubjects,
  getCurriculumRecommendations,
  getCurriculumSourceInfo,
} from '../../services/evaluation/curriculumDataService';
import { saveBlueprint } from '../../services/evaluation/evaluationStorageService';
import {
  exportBlueprintToExcel,
  exportBlueprintToWordDocx,
} from '../../services/evaluation/evaluationExportService';
import { EvaluationMaterialInput } from './EvaluationMaterialInput';
import { PillStepper } from '../analysis/PillStepper';

interface EvaluationKisiKisiViewProps {
  onSelectBlueprintForQuestions?: (
    blueprint: EvaluationBlueprint
  ) => void;

  // Blueprint yang dikirim dari menu Naskah Soal saat guru menekan Edit.
  // Jika tersedia, seluruh data blueprint dipulihkan ke form dan editor.
  initialBlueprint?: EvaluationBlueprint | null;
}

const PRESET_SUBJECTS = [
  ...getCurriculumSubjects(),
  'Lainnya (Ketik Custom...)',
];

const PRESET_GRADES = [
  'Kelas 1',
  'Kelas 2',
  'Kelas 3',
  'Kelas 4',
  'Kelas 5',
  'Kelas 6',
];

export const EvaluationKisiKisiView: React.FC<
  EvaluationKisiKisiViewProps
> = ({
  onSelectBlueprintForQuestions,
  initialBlueprint,
}) => {
  // ============================================================
  // STEP & MODE STATE
  // ============================================================
  const [currentStep, setCurrentStep] = useState<1 | 2>(1);
  const [creationMode, setCreationMode] = useState<'manual' | 'upload'>('manual');
  const [showModePicker, setShowModePicker] = useState<boolean>(!initialBlueprint);

  // ============================================================
  // UPLOAD NASKAH SOAL STATE
  // ============================================================
  const [uploadedExamFile, setUploadedExamFile] = useState<{
    name: string;
    size: number;
    mimeType: string;
    base64Data?: string;
    extractedText?: string;
  } | null>(null);
  const [isParsingUploadFile, setIsParsingUploadFile] = useState(false);
  const [uploadAutoDetectMeta, setUploadAutoDetectMeta] = useState(true);
  const [uploadErrorMessage, setUploadErrorMessage] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const uploadFileInputRef = React.useRef<HTMLInputElement>(null);

  // ============================================================
  // FORM STATE
  // ============================================================
  const [subjectSelect, setSubjectSelect] = useState(
    PRESET_SUBJECTS[0] || ''
  );

  const [customSubject, setCustomSubject] = useState('');
  const [selectedGrade, setSelectedGrade] = useState('Kelas 1');
  const [rombel, setRombel] = useState('');
  const [semester, setSemester] = useState('1 (Ganjil)');
  const [schoolYear, setSchoolYear] = useState('2026/2027');
  const [examType, setExamType] = useState(
    'SAS (Sumatif Akhir Semester)'
  );
  const [teacherName, setTeacherName] = useState('');

  const className = rombel.trim()
    ? `${selectedGrade} (${rombel.trim()})`
    : selectedGrade;

  // ============================================================
  // MULTI BAB / TOPIK
  // ============================================================
  const [topics, setTopics] = useState<EvaluationTopicItem[]>([
    {
      id: 'topic_1',
      title: 'Bab 1: Surah Al-Ikhlas & Surah Al-Falaq',
      subTopics:
        'Membaca, menulis, dan memahami pesan pokok surah pendek',
    },
  ]);

  // ============================================================
  // DISTRIBUSI BUTIR SOAL
  // ============================================================
  const [pgCount, setPgCount] = useState<number>(20);
  const [pgOptions, setPgOptions] =
    useState<MultipleChoiceOptionsCount>('A-C');

  const [isianCount, setIsianCount] = useState<number>(5);
  const [menjodohkanCount, setMenjodohkanCount] =
    useState<number>(5);
  const [uraianCount, setUraianCount] = useState<number>(0);
  const [outputStyle, setOutputStyle] = useState<'concise' | 'detailed'>('concise');

  // ============================================================
  // MATERIAL SOURCES
  // ============================================================
  const [materials, setMaterials] =
    useState<EvaluationMaterialSource>({
      textNotes: '',
      images: [],
      files: [],
    });

  // ============================================================
  // BLUEPRINT STATE
  // ============================================================
  const [activeBlueprint, setActiveBlueprint] =
    useState<EvaluationBlueprint | null>(null);

  const [isLoading, setIsLoading] = useState(false);

  const [
    isLoadingCurriculumRecommendation,
    setIsLoadingCurriculumRecommendation,
  ] = useState(false);

  const [
    curriculumRecommendations,
    setCurriculumRecommendations,
  ] = useState<
    {
      title: string;
      subTopics: string[];
      element: string;
      phase: string;
      curriculumGoal: string;
    }[]
  >([]);

  const [saveSuccessMessage, setSaveSuccessMessage] =
    useState<string | null>(null);

  // ============================================================
  // EFFECTIVE SUBJECT
  // ============================================================
  const effectiveSubjectName =
    subjectSelect === 'Lainnya (Ketik Custom...)'
      ? customSubject.trim() || 'Mata Pelajaran Kustom'
      : subjectSelect;

  // ============================================================
  // RESTORE BLUEPRINT SAAT DATANG DARI TOMBOL "EDIT"
  // ============================================================
  useEffect(() => {
    if (!initialBlueprint) return;

    /*
     * Jangan hanya mengisi identitas.
     * Seluruh struktur kisi-kisi dipulihkan agar Bab/Materi,
     * indikator, level kognitif, bentuk soal, distribusi, dan
     * seluruh item tetap sama seperti sebelum guru pindah ke
     * menu Naskah Soal.
     */

    setActiveBlueprint(initialBlueprint);
    setCurrentStep(2);
    setShowModePicker(false);

    // Pulihkan identitas.
    const matchingSubject = PRESET_SUBJECTS.includes(
      initialBlueprint.subjectName
    );

    if (matchingSubject) {
      setSubjectSelect(initialBlueprint.subjectName);
      setCustomSubject('');
    } else {
      setSubjectSelect('Lainnya (Ketik Custom...)');
      setCustomSubject(initialBlueprint.subjectName || '');
    }

    if (initialBlueprint.className) {
      const rawClass = initialBlueprint.className;
      const numMatch = rawClass.match(/\d+/);

      if (
        numMatch &&
        ['1', '2', '3', '4', '5', '6'].includes(
          numMatch[0]
        )
      ) {
        setSelectedGrade(`Kelas ${numMatch[0]}`);
      } else {
        setSelectedGrade('Kelas 1');
      }

      if (
        rawClass.includes('(') &&
        rawClass.includes(')')
      ) {
        const inner = rawClass.substring(
          rawClass.indexOf('(') + 1,
          rawClass.lastIndexOf(')')
        );

        setRombel(inner.trim());
      } else if (rawClass.includes('-')) {
        const parts = rawClass.split('-');
        setRombel(
          parts.slice(1).join('-').trim()
        );
      } else if (
        !rawClass.startsWith('Kelas ') &&
        !['1', '2', '3', '4', '5', '6'].includes(
          rawClass.trim()
        )
      ) {
        setRombel(rawClass);
      } else {
        setRombel('');
      }
    } else {
      setSelectedGrade('Kelas 1');
      setRombel('');
    }

    setSemester(
      initialBlueprint.semester || '1 (Ganjil)'
    );

    setSchoolYear(
      initialBlueprint.schoolYear || '2026/2027'
    );

    setExamType(
      initialBlueprint.examType ||
        'SAS (Sumatif Akhir Semester)'
    );

    setTeacherName(
      initialBlueprint.teacherName || ''
    );

    // Pulihkan Bab/Materi yang tersimpan.
    if (
      Array.isArray(initialBlueprint.topics) &&
      initialBlueprint.topics.length > 0
    ) {
      setTopics(
        initialBlueprint.topics.map(
          (topic, index) => ({
            ...topic,
            id:
              topic.id ||
              `topic_restored_${Date.now()}_${index}`,
          })
        )
      );
    } else {
      /*
       * Jika blueprint lama belum memiliki field topics,
       * rekonstruksi minimal dari materi yang ada pada item.
       * Ini hanya fallback kompatibilitas.
       */
      const uniqueMaterials = Array.from(
        new Set(
          (initialBlueprint.items || [])
            .map((item) => item.material)
            .filter(
              (material): material is string =>
                Boolean(
                  material &&
                    material.trim()
                )
            )
        )
      );

      if (uniqueMaterials.length > 0) {
        setTopics(
          uniqueMaterials.map(
            (material, index) => ({
              id: `topic_restored_${Date.now()}_${index}`,
              title: material,
              subTopics: '',
            })
          )
        );
      }
    }

    // Pulihkan distribusi soal.
    if (initialBlueprint.distributionConfig) {
      const distribution =
        initialBlueprint.distributionConfig;

      setPgCount(
        Math.max(
          0,
          distribution.pgCount || 0
        )
      );

      setPgOptions(
        distribution.pgOptions || 'A-C'
      );

      setIsianCount(
        Math.max(
          0,
          distribution.isianCount || 0
        )
      );

      setMenjodohkanCount(
        Math.max(
          0,
          distribution.menjodohkanCount || 0
        )
      );

      setUraianCount(
        Math.max(
          0,
          distribution.uraianCount || 0
        )
      );

      if (distribution.outputStyle) {
        setOutputStyle(distribution.outputStyle);
      } else if (initialBlueprint.outputStyle) {
        setOutputStyle(initialBlueprint.outputStyle);
      }
    } else {
      /*
       * Fallback untuk blueprint lama yang belum memiliki
       * distributionConfig: hitung dari item yang tersimpan.
       */
      const items =
        initialBlueprint.items || [];

      const countByForm = (
        form: QuestionForm
      ) =>
        items.filter(
          (item) =>
            normalizeQuestionForm(
              item.questionForm
            ) === form
        ).length;

      setPgCount(countByForm('PG'));
      setIsianCount(countByForm('ISIAN'));
      setMenjodohkanCount(
        countByForm('MENJODOHKAN')
      );
      setUraianCount(
        countByForm('URAIAN')
      );

      setPgOptions('A-C');
    }

    /*
     * Material/bahan ajar tidak disimpan di EvaluationBlueprint
     * saat ini, sehingga jangan menimpa state materials dengan data
     * kosong. Data yang ada di form tetap dipertahankan.
     */
  }, [initialBlueprint]);

  // ============================================================
  // TOTAL SOAL
  // ============================================================
  const totalCalculatedItems =
    pgCount +
    isianCount +
    menjodohkanCount +
    uraianCount;

  // ============================================================
  // CURRICULUM RECOMMENDATION
  // ============================================================
  const handleRecommendCurriculum =
    async () => {
      setIsLoadingCurriculumRecommendation(
        true
      );

      try {
        // 1. Dapatkan rekomendasi langsung dari file JSON
        // yang sudah ter-bundle.
        const localRecommendations =
          getCurriculumRecommendations(
            effectiveSubjectName,
            selectedGrade
          );

        let recommendedList =
          localRecommendations;

        // 2. Coba juga request ke endpoint server
        // jika server aktif.
        try {
          const response =
            await fetch(
              '/api/evaluation/recommend-curriculum',
              {
                method: 'POST',
                headers: {
                  'Content-Type':
                    'application/json',
                },
                body: JSON.stringify({
                  subjectName:
                    effectiveSubjectName,
                  className,
                  semester,
                  schoolYear,
                }),
              }
            );

          if (response.ok) {
            const data =
              await response.json();

            if (
              Array.isArray(
                data.items
              ) &&
              data.items.length > 0
            ) {
              recommendedList =
                data.items;
            }
          }
        } catch {
          /*
           * Abaikan error jaringan backend
           * karena data lokal sudah berhasil
           * dimuat.
           */
        }

        if (
          recommendedList.length > 0
        ) {
          const newTopics: EvaluationTopicItem[] =
            recommendedList.map(
              (rec, idx) => ({
                id: `topic_${Date.now()}_${idx + 1}`,
                title: rec.title,
                subTopics:
                  Array.isArray(
                    rec.subTopics
                  )
                    ? rec.subTopics.join(
                        '\n'
                      )
                    : rec.subTopics || '',
              })
            );

          setTopics(newTopics);

          setCurriculumRecommendations(
            recommendedList
          );

          setSaveSuccessMessage(
            `Rekomendasi kurikulum untuk ${effectiveSubjectName} (${selectedGrade}) berhasil diterapkan!`
          );

          setTimeout(
            () =>
              setSaveSuccessMessage(
                null
              ),
            4000
          );
        } else {
          // Fallback jika mapel custom.
          setTopics([
            {
              id: `topic_${Date.now()}_1`,
              title: `Bab 1: Materi Pokok ${effectiveSubjectName}`,
              subTopics: `Pengenalan konsep dan pemahaman materi ${effectiveSubjectName}`,
            },
          ]);

          setSaveSuccessMessage(
            `Struktur topik disesuaikan untuk ${effectiveSubjectName}!`
          );

          setTimeout(
            () =>
              setSaveSuccessMessage(
                null
              ),
            3000
          );
        }
      } catch (error) {
        console.error(
          'Curriculum recommendation error:',
          error
        );
      } finally {
        setIsLoadingCurriculumRecommendation(
          false
        );
      }
    };

  const handleSelectCurriculumRecommendation =
    (recommendation: {
      title: string;
      subTopics: string[];
      element: string;
      phase: string;
      curriculumGoal: string;
    }) => {
      const nextIdx =
        topics.length + 1;

      setTopics([
        ...topics,
        {
          id: `topic_${Date.now()}_${nextIdx}`,
          title:
            recommendation.title,
          subTopics:
            recommendation.subTopics.join(
              '\n'
            ),
        },
      ]);

      setCurriculumRecommendations(
        (prev) =>
          prev.filter(
            (item) =>
              item.title !==
              recommendation.title
          )
      );
    };

  // ============================================================
  // TOPIC & SUB-TOPIC HANDLERS
  // ============================================================
  const getSubTopicList = (
    subTopics?: string
  ): string[] => {
    if (subTopics === undefined || subTopics === null) return [''];

    const list = subTopics.split('\n');

    return list.length > 0
      ? list
      : [''];
  };

  const handleUpdateSubTopic = (
    topicId: string,
    subIdx: number,
    value: string
  ) => {
    setTopics((prev) =>
      prev.map((t) => {
        if (t.id !== topicId)
          return t;

        const list = [
          ...getSubTopicList(
            t.subTopics
          ),
        ];

        list[subIdx] = value;

        return {
          ...t,
          subTopics:
            list.join('\n'),
        };
      })
    );
  };

  const handleAddSubTopic = (
    topicId: string,
    afterIdx: number
  ) => {
    setTopics((prev) =>
      prev.map((t) => {
        if (t.id !== topicId)
          return t;

        const list = [
          ...getSubTopicList(
            t.subTopics
          ),
        ];

        list.splice(
          afterIdx + 1,
          0,
          ''
        );

        return {
          ...t,
          subTopics:
            list.join('\n'),
        };
      })
    );
  };

  const handleRemoveSubTopic = (
    topicId: string,
    subIdx: number
  ) => {
    setTopics((prev) =>
      prev.map((t) => {
        if (t.id !== topicId)
          return t;

        const list = [
          ...getSubTopicList(
            t.subTopics
          ),
        ];

        if (list.length <= 1) {
          return {
            ...t,
            subTopics: '',
          };
        }

        list.splice(subIdx, 1);

        return {
          ...t,
          subTopics:
            list.join('\n'),
        };
      })
    );
  };

  const handleAddTopic = () => {
    const nextIdx =
      topics.length + 1;

    setTopics([
      ...topics,
      {
        id: `topic_${Date.now()}`,
        title: `Bab ${nextIdx}: Materi Pokok ${nextIdx}`,
        subTopics: '',
      },
    ]);
  };

  const handleUpdateTopic = (
    id: string,
    field:
      | 'title'
      | 'subTopics',
    value: string
  ) => {
    setTopics(
      topics.map((t) =>
        t.id === id
          ? {
              ...t,
              [field]: value,
            }
          : t
      )
    );
  };

  const handleRemoveTopic = (
    id: string
  ) => {
    if (topics.length <= 1)
      return;

    setTopics(
      topics.filter(
        (t) => t.id !== id
      )
    );
  };

  // ============================================================
  // NORMALIZE QUESTION FORM
  // ============================================================
  const normalizeQuestionForm = (
    value: any
  ): QuestionForm => {
    const normalized = String(
      value || ''
    )
      .trim()
      .toUpperCase();

    if (
      normalized === 'PG' ||
      normalized.includes(
        'PILIHAN GANDA'
      ) ||
      normalized.includes(
        'MULTIPLE CHOICE'
      )
    ) {
      return 'PG';
    }

    if (
      normalized === 'ISIAN' ||
      normalized.includes(
        'ISIAN SINGKAT'
      ) ||
      normalized.includes('FILL')
    ) {
      return 'ISIAN';
    }

    if (
      normalized ===
        'MENJODOHKAN' ||
      normalized.includes(
        'MENJODOHKAN'
      ) ||
      normalized.includes(
        'MATCHING'
      )
    ) {
      return 'MENJODOHKAN';
    }

    if (
      normalized === 'URAIAN' ||
      normalized === 'ESSAY' ||
      normalized.includes(
        'URAIAN'
      ) ||
      normalized.includes(
        'ESSAY'
      )
    ) {
      return 'URAIAN';
    }

    return 'PG';
  };

  // ============================================================
  // DEFAULT MATERIAL
  // ============================================================
  const getDefaultMaterial = (
    index: number
  ): string => {
    if (topics.length === 0) {
      return effectiveSubjectName;
    }

    const topic =
      topics[
        index % topics.length
      ];

    return (
      topic?.title ||
      effectiveSubjectName
    );
  };

  // ============================================================
  // CREATE FALLBACK ITEM
  // ============================================================
  const createFallbackItem = (
    index: number,
    questionForm: QuestionForm
  ): EvaluationBlueprintItem => {
    const questionNumber =
      index + 1;

    return {
      id: `item_fallback_${Date.now()}_${index}`,
      number: questionNumber,
      material:
        getDefaultMaterial(index),
      curriculumGoal: '-',
      indicator:
        questionForm === 'PG'
          ? 'Peserta didik dapat memahami dan menjawab pertanyaan berdasarkan materi yang telah dipelajari.'
          : questionForm ===
            'ISIAN'
          ? 'Peserta didik dapat melengkapi jawaban dengan konsep atau informasi yang tepat.'
          : questionForm ===
            'MENJODOHKAN'
          ? 'Peserta didik dapat memasangkan pernyataan dengan jawaban yang sesuai.'
          : 'Peserta didik dapat menjelaskan atau menganalisis materi dengan tepat.',
      cognitiveLevel: 'C2',
      questionForm,
      questionNumber: `${questionNumber}`,
    };
  };

  // ============================================================
  // BUILD TARGET QUESTION FORMS
  // ============================================================
  const buildTargetQuestionForms = (
    distribution: EvaluationDistributionConfig
  ): QuestionForm[] => {
    const forms: QuestionForm[] =
      [];

    for (
      let i = 0;
      i <
      Math.max(
        0,
        distribution.pgCount
      );
      i++
    ) {
      forms.push('PG');
    }

    for (
      let i = 0;
      i <
      Math.max(
        0,
        distribution.isianCount
      );
      i++
    ) {
      forms.push('ISIAN');
    }

    for (
      let i = 0;
      i <
      Math.max(
        0,
        distribution.menjodohkanCount
      );
      i++
    ) {
      forms.push('MENJODOHKAN');
    }

    for (
      let i = 0;
      i <
      Math.max(
        0,
        distribution.uraianCount
      );
      i++
    ) {
      forms.push('URAIAN');
    }

    return forms;
  };

  // ============================================================
  // NORMALIZE GENERATED BLUEPRINT
  // ============================================================
  const normalizeGeneratedBlueprint = (
    generated: EvaluationBlueprint,
    distribution: EvaluationDistributionConfig
  ): EvaluationBlueprint => {
    const targetForms =
      buildTargetQuestionForms(
        distribution
      );

    const targetTotal =
      targetForms.length;

    const sourceItems =
      Array.isArray(
        generated?.items
      )
        ? generated.items
        : [];

    /*
     * AI hanya bertugas membuat isi kisi-kisi.
     * Jumlah dan distribusi bentuk soal ditentukan
     * sepenuhnya oleh parameter guru.
     */
    const normalizedItems: EvaluationBlueprintItem[] =
      [];

    for (
      let index = 0;
      index < targetTotal;
      index++
    ) {
      const targetForm =
        targetForms[index];

      const aiItem =
        sourceItems[index];

      if (aiItem) {
        normalizedItems.push({
          ...aiItem,

          id:
            aiItem.id ||
            `item_${Date.now()}_${index}`,

          number:
            index + 1,

          material:
            aiItem.material ||
            getDefaultMaterial(
              index
            ),

          curriculumGoal:
            aiItem.curriculumGoal ||
            '-',

          indicator:
            aiItem.indicator ||
            'Peserta didik dapat memahami dan menerapkan materi dengan tepat.',

          cognitiveLevel:
            aiItem.cognitiveLevel ||
            'C2',

          /*
           * questionForm AI diabaikan dan
           * diganti berdasarkan distribusi guru.
           */
          questionForm:
            targetForm,

          /*
           * Nomor soal disusun ulang.
           */
          questionNumber:
            `${index + 1}`,
        });
      } else {
        normalizedItems.push(
          createFallbackItem(
            index,
            targetForm
          )
        );
      }
    }

    /*
     * Jika AI menghasilkan lebih banyak item,
     * item tambahan tidak digunakan.
     */
    return {
      ...generated,
      items: normalizedItems,
    };
  };

  // ============================================================
  // VALIDASI AKHIR DISTRIBUSI
  // ============================================================
  const validateBlueprintDistribution = (
    blueprint: EvaluationBlueprint,
    distribution: EvaluationDistributionConfig
  ) => {
    const items =
      blueprint.items || [];

    const countPG =
      items.filter(
        (item) =>
          normalizeQuestionForm(
            item.questionForm
          ) === 'PG'
      ).length;

    const countIsian =
      items.filter(
        (item) =>
          normalizeQuestionForm(
            item.questionForm
          ) === 'ISIAN'
      ).length;

    const countMenjodohkan =
      items.filter(
        (item) =>
          normalizeQuestionForm(
            item.questionForm
          ) ===
          'MENJODOHKAN'
      ).length;

    const countUraian =
      items.filter(
        (item) =>
          normalizeQuestionForm(
            item.questionForm
          ) === 'URAIAN'
      ).length;

    const expectedTotal =
      distribution.pgCount +
      distribution.isianCount +
      distribution.menjodohkanCount +
      distribution.uraianCount;

    const actualTotal =
      items.length;

    return {
      valid:
        actualTotal ===
          expectedTotal &&
        countPG ===
          distribution.pgCount &&
        countIsian ===
          distribution.isianCount &&
        countMenjodohkan ===
          distribution.menjodohkanCount &&
        countUraian ===
          distribution.uraianCount,

      actualTotal,
      expectedTotal,

      countPG,
      countIsian,
      countMenjodohkan,
      countUraian,
    };
  };

  // ============================================================
  // GENERATE KISI-KISI
  // ============================================================
  const handleGenerate = async () => {
    if (
      totalCalculatedItems <= 0
    ) {
      return;
    }

    setIsLoading(true);

    try {
      const distributionConfig: EvaluationDistributionConfig =
        {
          pgCount,
          pgOptions,
          isianCount,
          menjodohkanCount,
          uraianCount,
          outputStyle,
        };

      /*
       * Simpan target distribusi sebelum memanggil AI.
       */
      const requestedTotal =
        totalCalculatedItems;

      const cleanedTopics = topics.map((t) => ({
        ...t,
        subTopics: t.subTopics
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
          .join('\n'),
      }));

      const generated =
        await generateBlueprintWithAi({
          subjectName:
            effectiveSubjectName,
          className,
          semester,
          schoolYear,
          examType,
          teacherName,
          materialTopic: cleanedTopics
            .map((t) => t.title)
            .join(', '),
          topics: cleanedTopics,
          materials,
          outputStyle,

          /*
           * Jumlah total tetap dikirim ke AI.
           */
          itemCount:
            requestedTotal,

          /*
           * Distribusi juga dikirim ke AI.
           */
          distributionConfig,
        });

      /*
       * ========================================================
       * NORMALISASI HASIL AI
       * ========================================================
       */
      const normalizedBlueprint =
        normalizeGeneratedBlueprint(
          generated,
          distributionConfig
        );

      /*
       * Validasi tambahan sebelum disimpan.
       */
      const validation =
        validateBlueprintDistribution(
          normalizedBlueprint,
          distributionConfig
        );

      if (!validation.valid) {
        throw new Error(
          `Distribusi kisi-kisi tidak valid. ` +
            `Target ${validation.expectedTotal} soal, ` +
            `hasil ${validation.actualTotal} soal.`
        );
      }

      /*
       * ========================================================
       * BENTUK BLUEPRINT FINAL
       * ========================================================
       *
       * Semua metadata aktual dari form guru
       * dipastikan masuk ke blueprint.
       */
      const blueprintWithSourceData: EvaluationBlueprint =
        {
          ...normalizedBlueprint,

          subjectName:
            effectiveSubjectName,

          className,

          semester,

          schoolYear,

          examType,

          teacherName,

          topics: [...cleanedTopics],

          distributionConfig: {
            ...distributionConfig,
          },

          outputStyle,

          updatedAt:
            new Date().toISOString(),
        };

      /*
       * ========================================================
       * AUTO-PERSISTENCE
       * ========================================================
       *
       * PERUBAHAN UTAMA MODUL 1:
       *
       * Begitu Generate berhasil dan validasi lolos,
       * blueprint langsung disimpan ke Evaluation Storage.
       *
       * saveBlueprint() menggunakan blueprint.id yang sama,
       * sehingga:
       * - blueprint baru -> dibuat
       * - blueprint lama -> diperbarui
       *
       * Tidak membuat salinan baru secara otomatis.
       */
      saveBlueprint(
        blueprintWithSourceData
      );

      /*
       * Setelah berhasil dipersist,
       * baru tampilkan hasil di editor.
       */
      setActiveBlueprint(
        blueprintWithSourceData
      );

      setCurrentStep(2);

      setSaveSuccessMessage(
        'Kisi-kisi berhasil dibuat dan otomatis disimpan ke Bank Kisi-Kisi.'
      );

      setTimeout(
        () =>
          setSaveSuccessMessage(
            null
          ),
        4000
      );
    } catch (err) {
      console.error(
        'Failed to generate blueprint:',
        err
      );

      const message =
        err instanceof Error
          ? err.message
          : 'Gagal membuat kisi-kisi.';

      setUploadErrorMessage(message);
    } finally {
      setIsLoading(false);
    }
  };

  // ============================================================
  // PARSE & UPLOAD FILE NASKAH SOAL (PDF / WORD)
  // ============================================================
  const processExamUploadFile = async (file: File) => {
    setUploadErrorMessage(null);
    const fileNameLower = file.name.toLowerCase();
    const isPdf = fileNameLower.endsWith('.pdf') || file.type === 'application/pdf';
    const isWord = fileNameLower.endsWith('.docx') || fileNameLower.endsWith('.doc');
    const isTxt = fileNameLower.endsWith('.txt') || file.type === 'text/plain';

    if (!isPdf && !isWord && !isTxt) {
      setUploadErrorMessage('Format file belum didukung. Unggah file PDF (.pdf) atau Word (.docx / .doc).');
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      setUploadErrorMessage('Ukuran file maksimal 15 MB agar dapat diproses dengan lancar.');
      return;
    }

    setIsParsingUploadFile(true);
    try {
      if (isPdf) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Gagal membaca file PDF.'));
          reader.readAsDataURL(file);
        });
        setUploadedExamFile({
          name: file.name,
          size: file.size,
          mimeType: 'application/pdf',
          base64Data: dataUrl,
        });
      } else if (isTxt) {
        const text = await file.text();
        if (!text.trim()) {
          throw new Error('Isi file teks kosong.');
        }
        setUploadedExamFile({
          name: file.name,
          size: file.size,
          mimeType: 'text/plain',
          extractedText: text.trim(),
        });
      } else {
        const buffer = await file.arrayBuffer();
        let extractedText = '';
        try {
          const res = await mammoth.extractRawText({ arrayBuffer: buffer });
          if (res?.value && res.value.trim().length > 10) {
            extractedText = res.value.trim();
          }
        } catch {
          // fallback XML below
        }

        if (!extractedText) {
          const decoder = new TextDecoder('utf-8', { fatal: false });
          const rawContent = decoder.decode(new Uint8Array(buffer));
          const pRegex = /<w:p[^>]*>([\s\S]*?)<\/w:p>/g;
          const paragraphs: string[] = [];
          let pMatch;
          while ((pMatch = pRegex.exec(rawContent)) !== null) {
            const pInner = pMatch[1];
            const wtRegex = /<w:t[^>]*>([\s\S]*?)<\/w:t>/g;
            let tMatch;
            const tTexts: string[] = [];
            while ((tMatch = wtRegex.exec(pInner)) !== null) {
              if (tMatch[1]) tTexts.push(tMatch[1]);
            }
            const joined = tTexts.join('').trim();
            if (joined) paragraphs.push(joined);
          }
          extractedText = paragraphs.join('\n').trim();
        }

        if (!extractedText || extractedText.length < 15) {
          throw new Error(
            'Teks soal di dalam file Word (.doc/.docx) tidak terbaca. Jika file berformat .doc lama, simpan ulang sebagai .docx atau .pdf terlebih dahulu.'
          );
        }

        setUploadedExamFile({
          name: file.name,
          size: file.size,
          mimeType:
            file.type ||
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          extractedText,
        });
      }
    } catch (err) {
      setUploadedExamFile(null);
      setUploadErrorMessage(
        err instanceof Error ? err.message : 'Gagal membaca dokumen soal.'
      );
    } finally {
      setIsParsingUploadFile(false);
    }
  };

  const handleGenerateFromUploadedExam = async () => {
    if (!uploadedExamFile) {
      setUploadErrorMessage('Silakan unggah file soal PDF atau Word terlebih dahulu.');
      return;
    }

    setUploadErrorMessage(null);
    setIsLoading(true);
    try {
      const blueprint = await generateBlueprintFromExamFile({
        examFile: {
          name: uploadedExamFile.name,
          mimeType: uploadedExamFile.mimeType,
          base64Data: uploadedExamFile.base64Data,
          extractedText: uploadedExamFile.extractedText,
        },
        subjectName: uploadAutoDetectMeta ? undefined : effectiveSubjectName,
        className: uploadAutoDetectMeta ? undefined : className,
        semester: uploadAutoDetectMeta ? undefined : semester,
        schoolYear: schoolYear.trim() || undefined,
        examType: uploadAutoDetectMeta ? undefined : examType,
        teacherName: teacherName.trim() || undefined,
        outputStyle,
      });

      // Sinkronkan identitas terdeteksi ke state form agar konsisten saat Simpan / Export
      const matchingSubject = PRESET_SUBJECTS.includes(blueprint.subjectName);
      if (matchingSubject) {
        setSubjectSelect(blueprint.subjectName);
        setCustomSubject('');
      } else if (blueprint.subjectName) {
        setSubjectSelect('Lainnya (Ketik Custom...)');
        setCustomSubject(blueprint.subjectName);
      }

      if (blueprint.className) {
        const numMatch = blueprint.className.match(/\d+/);
        if (numMatch && ['1', '2', '3', '4', '5', '6'].includes(numMatch[0])) {
          setSelectedGrade(`Kelas ${numMatch[0]}`);
        }
      }
      if (blueprint.semester) setSemester(blueprint.semester);
      if (blueprint.schoolYear) setSchoolYear(blueprint.schoolYear);
      if (blueprint.examType) setExamType(blueprint.examType);
      if (Array.isArray(blueprint.topics) && blueprint.topics.length > 0) {
        setTopics(blueprint.topics);
      }
      if (blueprint.distributionConfig) {
        setPgCount(blueprint.distributionConfig.pgCount || 0);
        setIsianCount(blueprint.distributionConfig.isianCount || 0);
        setMenjodohkanCount(blueprint.distributionConfig.menjodohkanCount || 0);
        setUraianCount(blueprint.distributionConfig.uraianCount || 0);
      }

      saveBlueprint(blueprint);
      setActiveBlueprint(blueprint);
      setCurrentStep(2);
      setSaveSuccessMessage(
        `Kisi-kisi (${blueprint.items.length} butir soal) berhasil disusun otomatis dari file "${uploadedExamFile.name}" & disimpan ke Bank Kisi-Kisi!`
      );
      setTimeout(() => setSaveSuccessMessage(null), 6000);
    } catch (err) {
      setUploadErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal menyusun kisi-kisi dari file soal.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  // ============================================================
  // UPDATE ITEM
  // ============================================================
  const handleUpdateItem = (
    id: string,
    field: keyof EvaluationBlueprintItem,
    val: any
  ) => {
    if (!activeBlueprint)
      return;

    const updatedItems =
      activeBlueprint.items.map(
        (item) => {
          if (item.id === id) {
            return {
              ...item,
              [field]: val,
            };
          }

          return item;
        }
      );

    setActiveBlueprint({
      ...activeBlueprint,
      items: updatedItems,
    });
  };

  // ============================================================
  // ADD ITEM MANUAL
  // ============================================================
  const handleAddItem = () => {
    if (!activeBlueprint)
      return;

    const nextNum =
      activeBlueprint.items
        .length + 1;

    const firstTopic =
      topics[0]?.title ||
      activeBlueprint.subjectName;

    const newItem: EvaluationBlueprintItem =
      {
        id: `item_${Date.now()}`,
        number: nextNum,
        material: firstTopic,
        curriculumGoal: '-',
        indicator:
          'Peserta didik dapat menganalisis materi dengan tepat.',
        cognitiveLevel: 'C2',
        questionForm: 'PG',
        questionNumber:
          `${nextNum}`,
      };

    setActiveBlueprint({
      ...activeBlueprint,
      items: [
        ...activeBlueprint.items,
        newItem,
      ],
    });
  };

  // ============================================================
  // DELETE ITEM
  // ============================================================
  const handleDeleteItem = (
    id: string
  ) => {
    if (!activeBlueprint)
      return;

    const updated =
      activeBlueprint.items
        .filter(
          (it) => it.id !== id
        )
        .map(
          (it, idx) => ({
            ...it,
            number: idx + 1,
            questionNumber:
              `${idx + 1}`,
          })
        );

    setActiveBlueprint({
      ...activeBlueprint,
      items: updated,
    });
  };

  // ============================================================
  // SAVE
  // ============================================================
  const handleSave = () => {
    if (!activeBlueprint)
      return;

    /*
     * Saat mengedit blueprint lama,
     * identitas, topics, dan distributionConfig
     * terbaru ikut tersimpan dengan ID yang sama.
     */
    const blueprintToSave: EvaluationBlueprint =
      {
        ...activeBlueprint,

        subjectName:
          effectiveSubjectName,

        className,

        semester,

        schoolYear,

        examType,

        teacherName,

        topics,

        distributionConfig: {
          pgCount,
          pgOptions,
          isianCount,
          menjodohkanCount,
          uraianCount,
        },

        updatedAt:
          new Date().toISOString(),
      };

    setActiveBlueprint(
      blueprintToSave
    );

    saveBlueprint(
      blueprintToSave
    );

    setSaveSuccessMessage(
      'Kisi-kisi berhasil disimpan.'
    );

    setTimeout(
      () =>
        setSaveSuccessMessage(
          null
        ),
      3000
    );
  };

  // ============================================================
  // EXPORT EXCEL
  // ============================================================
  const handleExport = () => {
    if (!activeBlueprint)
      return;

    exportBlueprintToExcel(
      activeBlueprint
    );
  };

  // ============================================================
  // EXPORT WORD
  // ============================================================
  const handleExportWord =
    async () => {
      if (!activeBlueprint)
        return;

      await exportBlueprintToWordDocx(
        activeBlueprint
      );
    };

  // ============================================================
  // RENDER
  // ============================================================
  return (
    <div className="space-y-4 sm:space-y-5 relative">
      {/* ====================================================== */}
      {/* MODAL PEMILIHAN AWAL MODE PENYUSUNAN (BACKGROUND BLUR) */}
      {/* ====================================================== */}
      {showModePicker && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/35 backdrop-blur-md animate-in fade-in duration-200"
          role="dialog"
          aria-modal="true"
          aria-labelledby="kisi-mode-picker-title"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="px-5 sm:px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold uppercase tracking-wider mb-1.5">
                  <Sparkles className="w-3 h-3" />
                  Penyusunan Kisi-Kisi Soal
                </div>
                <h2
                  id="kisi-mode-picker-title"
                  className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight"
                >
                  Pilih Metode Penyusunan Kisi-Kisi
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pilih cara kerja yang paling sesuai dengan kebutuhan Anda hari ini. Anda dapat berganti mode kapan saja.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModePicker(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
                title="Tutup popup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mode Cards */}
            <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 bg-white">
              {/* Pilihan 1: Manual Input Form */}
              <button
                type="button"
                onClick={() => {
                  setCreationMode('manual');
                  setCurrentStep(1);
                  setShowModePicker(false);
                }}
                className="group text-left p-5 rounded-2xl border-2 border-slate-200 hover:border-emerald-500 bg-slate-50/70 hover:bg-emerald-50/40 transition-all cursor-pointer flex flex-col justify-between gap-4 shadow-sm hover:shadow-md"
              >
                <div className="space-y-3">
                  <div className="w-11 h-11 rounded-xl bg-emerald-100 border border-emerald-200 text-emerald-700 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <ClipboardEdit className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-extrabold text-slate-900">
                        Input Form Manual
                      </h3>
                    </div>
                    <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                      Isi identitas ujian, atur jumlah soal per bentuk (PG, Isian, Uraian), serta susun bab/topik dan bahan ajar secara terstruktur.
                    </p>
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-xs font-bold text-emerald-700">
                  <span>Gunakan Form Manual</span>
                  <span className="group-hover:translate-x-1 transition-transform">→</span>
                </div>
              </button>

              {/* Pilihan 2: Upload Soal (AI Otomatis -> Word) */}
              <button
                type="button"
                onClick={() => {
                  setCreationMode('upload');
                  setCurrentStep(1);
                  setShowModePicker(false);
                }}
                className="group text-left p-5 rounded-2xl border-2 border-emerald-200 hover:border-emerald-600 bg-emerald-50/40 hover:bg-emerald-50 transition-all cursor-pointer flex flex-col justify-between gap-4 shadow-sm hover:shadow-md relative"
              >
                <span className="absolute top-3.5 right-3.5 px-2 py-0.5 rounded-md bg-emerald-700 text-white text-[10px] font-bold">
                  Cepat (AI)
                </span>
                <div className="space-y-3">
                  <div className="w-11 h-11 rounded-xl bg-emerald-700 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                    <FileUp className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Upload Soal (PDF / Word)
                    </h3>
                    <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                      Unggah dokumen naskah soal yang sudah ada (.pdf / .docx). AI akan membaca setiap butir soal dan menghasilkan file kisi-kisi Word yang rapi &amp; siap edit.
                    </p>
                  </div>
                </div>
                <div className="pt-2 border-t border-emerald-200/70 flex items-center justify-between text-xs font-bold text-emerald-800">
                  <span>Upload Dokumen Soal</span>
                  <span className="group-hover:translate-x-1 transition-transform">→</span>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Action toolbar ditampilkan hanya pada tahap ekspor; header submenu tidak diulang. */}
      {activeBlueprint && currentStep === 2 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <button
            type="button"
            onClick={() => setShowModePicker(true)}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-800"
          >
            <Wand2 className="h-3.5 w-3.5" />
            Ganti Mode / Buat Baru
          </button>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setCurrentStep(1)}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition-colors hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Ubah Parameter
            </button>

            <button
              type="button"
              onClick={handleSave}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
            >
              <Save className="h-3.5 w-3.5" />
              Simpan
            </button>

            <button
              type="button"
              onClick={handleExportWord}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-800"
            >
              <FileText className="h-3.5 w-3.5" />
              Unduh Word (.docx)
            </button>

            <button
              type="button"
              onClick={handleExport}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Excel (.xlsx)
            </button>
          </div>
        </div>
      )}

      {/* ====================================================== */}
      {/* ERROR / SAVE MESSAGE */}
      {/* ====================================================== */}
      {uploadErrorMessage && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{uploadErrorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setUploadErrorMessage(null)}
            className="text-rose-500 hover:text-rose-700 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {saveSuccessMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-700 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />

          <span>
            {saveSuccessMessage}
          </span>
        </div>
      )}

      {/* ====================================================== */}
      {/* MODE SWITCH BAR (STEP 1) */}
      {/* ====================================================== */}
      {currentStep === 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-white border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-600 px-1">
              Mode Penyusunan:
            </span>
            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setCreationMode('manual');
                  setUploadErrorMessage(null);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  creationMode === 'manual'
                    ? 'bg-white text-emerald-800 shadow-sm border border-emerald-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ClipboardEdit className="w-3.5 h-3.5" />
                Input Form Manual
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreationMode('upload');
                  setUploadErrorMessage(null);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  creationMode === 'upload'
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileUp className="w-3.5 h-3.5" />
                Upload Soal (PDF / Word)
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowModePicker(true)}
            className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer px-2"
          >
            Tampilkan Panduan Pilihan Mode
          </button>
        </div>
      )}

      {/* ====================================================== */}
      {/* STEP 1 - MODE UPLOAD NASKAH SOAL (PDF / WORD) */}
      {/* ====================================================== */}
      {currentStep === 1 && creationMode === 'upload' && (
        <div className="space-y-4">
          <div className="p-4 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <FileUp className="w-4 h-4 text-emerald-700" />
                  Buat Kisi-Kisi Otomatis dari File Soal (PDF / Word)
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Unggah file soal yang sudah Anda miliki. AI akan membaca setiap butir soal, menyusun indikator &amp; level kognitifnya, lalu menyiapkan dokumen kisi-kisi Word (.docx) yang rapi dan bisa diedit.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                Format: .pdf, .docx, .doc, .txt
              </span>
            </div>

            {/* Dropzone Upload Soal */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingFile(false);
                const droppedFile = e.dataTransfer.files?.[0];
                if (droppedFile) processExamUploadFile(droppedFile);
              }}
              onClick={() => uploadFileInputRef.current?.click()}
              className={`rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center transition-all cursor-pointer ${
                isDraggingFile
                  ? 'border-emerald-500 bg-emerald-50/70'
                  : uploadedExamFile
                  ? 'border-emerald-300 bg-emerald-50/40'
                  : 'border-slate-300 bg-slate-50/70 hover:border-emerald-400 hover:bg-emerald-50/30'
              }`}
            >
              <input
                ref={uploadFileInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.txt,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(e) => {
                  const selected = e.target.files?.[0];
                  if (selected) processExamUploadFile(selected);
                  e.target.value = '';
                }}
                className="hidden"
              />

              {isParsingUploadFile ? (
                <div className="flex flex-col items-center gap-2 py-2">
                  <Loader2 className="w-8 h-8 text-emerald-700 animate-spin" />
                  <p className="text-xs font-bold text-slate-700">
                    Sedang membaca dokumen soal...
                  </p>
                </div>
              ) : uploadedExamFile ? (
                <div className="flex flex-col items-center gap-2.5">
                  <div className="w-12 h-12 rounded-xl bg-emerald-100 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                    <FileText className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-sm font-extrabold text-slate-900">
                      {uploadedExamFile.name}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {(uploadedExamFile.size / 1024).toFixed(1)} KB •{' '}
                      {uploadedExamFile.mimeType === 'application/pdf'
                        ? 'Dokumen PDF siap dianalisis AI'
                        : `${uploadedExamFile.extractedText?.length || 0} karakter soal berhasil diekstrak`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="px-3 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                      Ganti File Soal
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setUploadedExamFile(null);
                      }}
                      className="px-3 py-1 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2.5">
                  <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 text-emerald-700 flex items-center justify-center shadow-sm">
                    <Upload className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-800">
                      Klik untuk memilih file soal atau seret ke area ini
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Mendukung Naskah Soal PDF (.pdf) atau Microsoft Word (.docx / .doc) maksimal 15 MB
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Pengaturan Metadata & Gaya Kisi-Kisi */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-slate-800">
                    Identitas Kisi-Kisi &amp; Gaya Rumusan AI
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Bisa dideteksi otomatis dari kop soal atau disesuaikan manual oleh guru.
                  </p>
                </div>

                <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={uploadAutoDetectMeta}
                    onChange={(e) => setUploadAutoDetectMeta(e.target.checked)}
                    className="accent-emerald-700 rounded cursor-pointer"
                  />
                  <span>Deteksi Mapel, Kelas &amp; Jenis Ujian Otomatis dari File</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Guru Pengampu
                  </label>
                  <input
                    type="text"
                    value={teacherName}
                    onChange={(e) => setTeacherName(e.target.value)}
                    placeholder="Nama Lengkap & Gelar"
                    className="w-full bg-white border border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 rounded-xl px-3 py-2 text-xs text-slate-800 font-medium outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tahun Pelajaran
                  </label>
                  <input
                    type="text"
                    value={schoolYear}
                    onChange={(e) => setSchoolYear(e.target.value)}
                    placeholder="2026/2027"
                    className="w-full bg-white border border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 rounded-xl px-3 py-2 text-xs text-slate-800 font-medium outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Gaya Penulisan Indikator Kisi-Kisi
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setOutputStyle('concise')}
                      className={`px-3 py-2 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                        outputStyle === 'concise'
                          ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-bold'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      Ringkas &amp; Padat
                    </button>
                    <button
                      type="button"
                      onClick={() => setOutputStyle('detailed')}
                      className={`px-3 py-2 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                        outputStyle === 'detailed'
                          ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-bold'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      Detail &amp; Lengkap
                    </button>
                  </div>
                </div>
              </div>

              {!uploadAutoDetectMeta && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-200">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Mata Pelajaran
                    </label>
                    <select
                      value={subjectSelect}
                      onChange={(e) => setSubjectSelect(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 font-medium outline-none cursor-pointer"
                    >
                      {PRESET_SUBJECTS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    {subjectSelect === 'Lainnya (Ketik Custom...)' && (
                      <input
                        type="text"
                        value={customSubject}
                        onChange={(e) => setCustomSubject(e.target.value)}
                        placeholder="Ketik mata pelajaran..."
                        className="mt-1.5 w-full bg-white border border-emerald-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 outline-none"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Jenjang Kelas
                    </label>
                    <select
                      value={selectedGrade}
                      onChange={(e) => setSelectedGrade(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 font-medium outline-none cursor-pointer"
                    >
                      {PRESET_GRADES.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Jenis Asesmen
                    </label>
                    <select
                      value={examType}
                      onChange={(e) => setExamType(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 font-medium outline-none cursor-pointer"
                    >
                      <option value="STS 1 (Sumatif Tengah Semester 1)">STS 1 (Sumatif Tengah Semester 1)</option>
                      <option value="SAS 1 (Sumatif Akhir Semester 1)">SAS 1 (Sumatif Akhir Semester 1)</option>
                      <option value="STS 2 (Sumatif Tengah Semester 2)">STS 2 (Sumatif Tengah Semester 2)</option>
                      <option value="SAT / SAS 2 (Sumatif Akhir Tahun)">SAT / SAS 2 (Sumatif Akhir Tahun)</option>
                      <option value="Sumatif Harian / Formatif">Sumatif Harian / Formatif</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Semester
                    </label>
                    <select
                      value={semester}
                      onChange={(e) => setSemester(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 font-medium outline-none cursor-pointer"
                    >
                      <option value="1 (Ganjil)">1 (Ganjil)</option>
                      <option value="2 (Genap)">2 (Genap)</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-xs text-slate-500">
                Hasil kisi-kisi akan tampil di tabel pratinjau yang dapat Anda sunting sebelum diunduh sebagai file <b>Word (.docx)</b>.
              </p>

              <button
                type="button"
                disabled={isLoading || isParsingUploadFile || !uploadedExamFile}
                onClick={handleGenerateFromUploadedExam}
                className="px-6 py-3 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-extrabold text-xs rounded-xl shadow-md shadow-emerald-700/15 flex items-center gap-2 cursor-pointer transition-all disabled:cursor-not-allowed"
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>
                  {isLoading
                    ? 'AI Sedang Membaca Soal & Menyusun Kisi-Kisi...'
                    : 'Analisis Soal & Buat Kisi-Kisi Word'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================== */}
      {/* STEP 1 - MODE MANUAL INPUT FORM */}
      {/* ====================================================== */}
      {currentStep === 1 && creationMode === 'manual' && (
        <div className="space-y-5">
          {/* ================================================== */}
          {/* BLOK 1: IDENTITAS & PARAMETER ASESMEN */}
          {/* ================================================== */}
          <div className="p-3.5 sm:p-5 rounded-2xl bg-white border border-slate-200/90 shadow-sm space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Nama Guru Pengampu */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Guru Pengampu
                </label>

                <input
                  type="text"
                  value={teacherName}
                  onChange={(e) => setTeacherName(e.target.value)}
                  placeholder="Nama Lengkap & Gelar Guru"
                  className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 rounded-xl px-3 py-2 text-xs sm:text-[13px] text-slate-800 font-medium outline-none transition-colors duration-150"
                />
              </div>

              {/* Mata Pelajaran */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mata Pelajaran
                </label>

                <select
                  value={subjectSelect}
                  onChange={(e) => setSubjectSelect(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 rounded-xl px-3 py-2 text-xs sm:text-[13px] text-slate-800 font-medium outline-none cursor-pointer transition-colors duration-150"
                >
                  {PRESET_SUBJECTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                {subjectSelect === 'Lainnya (Ketik Custom...)' && (
                  <div className="mt-1.5">
                    <input
                      type="text"
                      value={customSubject}
                      onChange={(e) => setCustomSubject(e.target.value)}
                      placeholder="Ketik mata pelajaran custom..."
                      className="w-full bg-white border border-emerald-200 rounded-xl px-3 py-1.5 text-xs sm:text-[13px] text-emerald-800 font-medium outline-none placeholder:text-slate-500 transition-colors duration-150"
                    />
                  </div>
                )}
              </div>

              {/* Jenis Asesmen / Ujian */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Jenis Asesmen / Ujian
                </label>

                <select
                  value={examType}
                  onChange={(e) => setExamType(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 rounded-xl px-3 py-2 text-xs sm:text-[13px] text-slate-800 font-medium outline-none cursor-pointer transition-colors duration-150"
                >
                  <option value="STS 1 (Sumatif Tengah Semester 1)">
                    STS 1 (Sumatif Tengah Semester 1)
                  </option>

                  <option value="SAS 1 (Sumatif Akhir Semester 1)">
                    SAS 1 (Sumatif Akhir Semester 1)
                  </option>

                  <option value="STS 2 (Sumatif Tengah Semester 2)">
                    STS 2 (Sumatif Tengah Semester 2)
                  </option>

                  <option value="SAT / SAS 2 (Sumatif Akhir Tahun)">
                    SAT / SAS 2 (Sumatif Akhir Tahun)
                  </option>

                  <option value="Sumatif Harian / Formatif">
                    Sumatif Harian / Formatif
                  </option>
                </select>
              </div>

              {/* Tahun Pelajaran & Semester */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tahun Pelajaran
                  </label>

                  <input
                    type="text"
                    value={schoolYear}
                    onChange={(e) => setSchoolYear(e.target.value)}
                    placeholder="2026/2027"
                    className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 rounded-xl px-2.5 py-2 text-xs sm:text-[13px] text-slate-800 font-medium outline-none transition-colors duration-150"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Semester
                  </label>

                  <select
                    value={semester}
                    onChange={(e) => setSemester(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2 py-2 text-xs sm:text-[13px] text-slate-800 font-medium outline-none cursor-pointer transition-colors duration-150"
                  >
                    <option value="1 (Ganjil)">1 (Ganjil)</option>

                    <option value="2 (Genap)">2 (Genap)</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* ================================================== */}
          {/* BLOK 2: KELAS, DISTRIBUSI SOAL & GAYA PENULISAN AI */}
          {/* ================================================== */}
          <div className="p-3.5 sm:p-5 rounded-2xl bg-white border border-slate-200/90 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-xs font-black text-emerald-700 uppercase tracking-wider flex items-center gap-2">
                  <Layers className="w-4 h-4" />
                  2. Pengaturan Kelas, Distribusi Soal & Mode AI
                </h3>

                <p className="text-[11px] text-slate-500 mt-0.5">
                  Atur kelas target, spesifikasi jumlah soal per bagian, serta kedalaman hasil AI secara compact.
                </p>
              </div>

              {/* TOTAL SOAL BADGE */}
              <div className="px-3 py-2 bg-emerald-50 border border-emerald-100 rounded-xl flex items-center gap-2.5 shadow-sm shadow-emerald-900/5">
                <span className="text-[10px] text-emerald-800 font-bold uppercase tracking-wide">
                  Total Target:
                </span>

                <span className="text-lg font-black text-emerald-800 leading-none">
                  {totalCalculatedItems}
                </span>

                <span className="text-[10px] text-emerald-700 font-bold uppercase tracking-wide">
                  SOAL
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Sub-block 1: Kelas & Fase (3 cols) */}
              <div className="lg:col-span-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-800 mb-2 flex items-center justify-between">
                    <span>🏫 Kelas & Fase</span>

                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {selectedGrade.includes('1') || selectedGrade.includes('2')
                        ? 'Fase A (Kls 1-2)'
                        : selectedGrade.includes('3') || selectedGrade.includes('4')
                        ? 'Fase B (Kls 3-4)'
                        : 'Fase C (Kls 5-6)'}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        Jenjang Kelas
                      </label>

                      <select
                        value={selectedGrade}
                        onChange={(e) => setSelectedGrade(e.target.value)}
                        className="w-full bg-white border border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 rounded-xl px-3 py-2 text-xs text-slate-800 font-bold outline-none cursor-pointer"
                      >
                        {PRESET_GRADES.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        Rombel / Paralel (Opsional)
                      </label>

                      <input
                        type="text"
                        value={rombel}
                        onChange={(e) => setRombel(e.target.value)}
                        placeholder="Contoh: 1A, 1B, Bilal..."
                        className="w-full bg-white border border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 rounded-xl px-3 py-2 text-xs text-slate-800 font-bold outline-none placeholder:text-slate-400"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200 text-[10px] text-slate-500">
                  Acuan CP otomatis disesuaikan dengan Fase Kurikulum Merdeka.
                </div>
              </div>

              {/* Sub-block 2: Distribusi Butir Soal (5 cols) */}
              <div className="lg:col-span-5 p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="text-xs font-bold text-slate-800 flex items-center justify-between mb-1">
                  <span>📝 Distribusi Form Soal</span>

                  <span className="text-[10px] text-slate-500 font-normal">
                    (PG, Isian, Menjodohkan, Uraian)
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {/* PG */}
                  <div className="p-2.5 rounded-lg bg-white border border-slate-200 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-800">1. PG (A)</span>

                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => setPgOptions('A-C')}
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold cursor-pointer transition-all ${
                            pgOptions === 'A-C'
                              ? 'bg-emerald-700 text-white'
                              : 'bg-slate-50 text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          A-C
                        </button>

                        <button
                          type="button"
                          onClick={() => setPgOptions('A-D')}
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold cursor-pointer transition-all ${
                            pgOptions === 'A-D'
                              ? 'bg-emerald-700 text-white'
                              : 'bg-slate-50 text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          A-D
                        </button>
                      </div>
                    </div>

                    <PillStepper
                      value={pgCount}
                      onChange={(val) => setPgCount(val)}
                      min={0}
                      max={50}
                      step={1}
                      className="w-full"
                    />
                  </div>

                  {/* ISIAN */}
                  <div className="p-2.5 rounded-lg bg-white border border-slate-200 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-700">2. Isian (B)</span>
                    </div>

                    <PillStepper
                      value={isianCount}
                      onChange={(val) => setIsianCount(val)}
                      min={0}
                      max={30}
                      step={1}
                      className="w-full"
                    />
                  </div>

                  {/* MENJODOHKAN */}
                  <div className="p-2.5 rounded-lg bg-white border border-slate-200 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-700">3. Menjodohkan (C)</span>
                    </div>

                    <PillStepper
                      value={menjodohkanCount}
                      onChange={(val) => setMenjodohkanCount(val)}
                      min={0}
                      max={15}
                      step={1}
                      className="w-full"
                    />
                  </div>

                  {/* URAIAN */}
                  <div className="p-2.5 rounded-lg bg-white border border-slate-200 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-emerald-700">4. Uraian (D)</span>
                    </div>

                    <PillStepper
                      value={uraianCount}
                      onChange={(val) => setUraianCount(val)}
                      min={0}
                      max={15}
                      step={1}
                      className="w-full"
                    />
                  </div>
                </div>
              </div>

              {/* Sub-block 3: Gaya Penulisan AI (4 cols) */}
              <div className="lg:col-span-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-800 flex items-center justify-between mb-1">
                    <span className="flex items-center gap-1.5 text-emerald-700">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-700" />
                      3. Gaya Penulisan AI
                    </span>
                  </div>

                  <div className="space-y-2">
                    {/* Ringkas & Padat */}
                    <div
                      onClick={() => setOutputStyle('concise')}
                      className={`p-2.5 rounded-xl border cursor-pointer transition-all ${
                        outputStyle === 'concise'
                          ? 'bg-emerald-50 border-emerald-300 ring-1 ring-emerald-100'
                          : 'bg-white border-slate-200 hover:border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                          ⚡ Ringkas & Padat
                          <span className="text-[9px] px-1.5 py-0.2 bg-emerald-500/20 text-emerald-700 border border-emerald-500/30 rounded font-semibold">
                            Default
                          </span>
                        </span>

                        <input
                          type="radio"
                          name="outputStyle"
                          checked={outputStyle === 'concise'}
                          onChange={() => setOutputStyle('concise')}
                          className="accent-emerald-600 cursor-pointer"
                        />
                      </div>

                      <p className="text-[10px] text-slate-500 mt-1 leading-tight">
                        Indikator & soal lugas pada inti (10-15 kata), hemat kertas cetak.
                      </p>
                    </div>

                    {/* Detail & Lengkap */}
                    <div
                      onClick={() => setOutputStyle('detailed')}
                      className={`p-2.5 rounded-xl border cursor-pointer transition-all ${
                        outputStyle === 'detailed'
                          ? 'bg-emerald-50 border-emerald-300 ring-1 ring-emerald-100'
                          : 'bg-white border-slate-200 hover:border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-slate-800">
                          📄 Detail & Lengkap
                        </span>

                        <input
                          type="radio"
                          name="outputStyle"
                          checked={outputStyle === 'detailed'}
                          onChange={() => setOutputStyle('detailed')}
                          className="accent-emerald-600 cursor-pointer"
                        />
                      </div>

                      <p className="text-[10px] text-slate-500 mt-1 leading-tight">
                        Indikator formal CP lengkap, soal naratif/cerita stimulus HOTS mendalam.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ================================================== */}
          {/* 2. MATERI */}
          {/* ================================================== */}
          <div className="p-3.5 sm:p-5 rounded-2xl bg-white border border-slate-200/90 shadow-sm space-y-4 sm:space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-xs font-black text-emerald-700 uppercase tracking-wider flex items-center gap-2">
                  <FolderTree className="w-4 h-4" />
                  2. Struktur Bab / Materi Pokok & Bahan Ajar Guru
                </h3>

                <p className="text-[11px] text-slate-500 mt-0.5">
                  Tentukan daftar Bab/Topik pokok yang diujikan beserta catatan teks, foto halaman buku, atau dokumen bahan ajar.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={
                    handleRecommendCurriculum
                  }
                  disabled={
                    isLoadingCurriculumRecommendation
                  }
                  className="px-3 py-2 bg-white hover:bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isLoadingCurriculumRecommendation ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}

                  {isLoadingCurriculumRecommendation
                    ? 'Membaca Kurikulum...'
                    : 'Rekomendasi dari Kurikulum'}
                </button>

                <button
                  type="button"
                  onClick={
                    handleAddTopic
                  }
                  className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Bab / Topik
                </button>
              </div>
            </div>

            {curriculumRecommendations.length >
              0 && (
              <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-100 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-black text-emerald-700">
                      Rekomendasi dari Acuan Kurikulum Nasional
                    </div>

                    <div className="text-[10px] text-slate-500 mt-1">
                      Berdasarkan CP, fase, dan elemen yang relevan dengan mata pelajaran dan kelas yang dipilih.
                    </div>
                  </div>

                  <button
  type="button"
  onClick={() =>
    setCurriculumRecommendations([])
  }
  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 hover:border-rose-300 cursor-pointer transition-all"
>
  Tutup
</button>
                </div>

                {curriculumRecommendations.map(
                  (
                    recommendation,
                    index
                  ) => (
                    <div
                      key={`${recommendation.title}-${index}`}
                      className="p-4 rounded-xl bg-white border border-slate-200 hover:border-emerald-300 transition-all"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800">
                            {
                              recommendation.title
                            }
                          </div>

                          <div className="flex flex-wrap gap-1.5 mt-2">
                            {recommendation.phase && (
                              <span className="text-[9px] px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-100">
                                {
                                  recommendation.phase
                                }
                              </span>
                            )}

                            {recommendation.element && (
                              <span className="text-[9px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                                {
                                  recommendation.element
                                }
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            handleSelectCurriculumRecommendation(
                              recommendation
                            )
                          }
                          className="shrink-0 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[10px] font-bold border border-emerald-200 cursor-pointer"
                        >
                          + Gunakan
                        </button>
                      </div>

                      {recommendation.curriculumGoal && (
                        <div className="mt-3">
                          <div className="text-[9px] uppercase tracking-wider font-bold text-slate-500">
                            Capaian Pembelajaran
                          </div>

                          <div className="text-[10px] text-slate-600 mt-1 leading-relaxed">
                            {
                              recommendation.curriculumGoal
                            }
                          </div>
                        </div>
                      )}

                      {recommendation.subTopics?.length >
                        0 && (
                        <div className="mt-3">
                          <div className="text-[9px] uppercase tracking-wider font-bold text-slate-500">
                            Rekomendasi Sub-Materi
                          </div>

                          <div className="flex flex-wrap gap-1.5 mt-1.5">
                            {recommendation.subTopics.map(
                              (
                                subTopic,
                                subIndex
                              ) => (
                                <span
                                  key={
                                    subIndex
                                  }
                                  className="text-[10px] px-2 py-1 rounded-lg bg-slate-100 text-slate-600"
                                >
                                  {
                                    subTopic
                                  }
                                </span>
                              )
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                )}
              </div>
            )}

            {/* LIST TOPIK */}
            <div className="space-y-4">
              {topics.map(
                (t, idx) => {
                  const subTopicList =
                    getSubTopicList(
                      t.subTopics
                    );

                  return (
                    <div
                      key={t.id}
                      className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4"
                    >
                      {/* Header Bab */}
                      <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
                        <div className="flex items-center gap-2.5 flex-1 min-w-0">
                          <div className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-black text-xs flex items-center justify-center shrink-0">
                            {idx + 1}
                          </div>

                          <div className="flex-1">
                            <label className="block text-[10px] font-extrabold text-emerald-700 uppercase tracking-wider mb-1">
                              Judul Bab / Lingkup Materi {idx + 1}
                            </label>

                            <input
                              type="text"
                              value={
                                t.title
                              }
                              onChange={(
                                e
                              ) =>
                                handleUpdateTopic(
                                  t.id,
                                  'title',
                                  e
                                    .target
                                    .value
                                )
                              }
                              placeholder={`Contoh: Bab ${idx + 1} Asmaul Husna & Akhlak`}
                              className="w-full bg-white border border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 rounded-xl px-3 py-2 text-xs text-slate-800 font-bold outline-none transition-colors duration-150"
                            />
                          </div>
                        </div>

                        {topics.length >
                          1 && (
                          <button
                            type="button"
                            onClick={() =>
                              handleRemoveTopic(
                                t.id
                              )
                            }
                            className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all cursor-pointer shrink-0"
                            title="Hapus Bab ini"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {/* Tabel Custom Sub-Materi */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
                            <span>
                              Sub-Materi / Poin Pembelajaran Pokok
                            </span>

                            <span className="text-[10px] text-slate-500 font-normal">
                              (Tekan tombol [+] di samping baris untuk menambah kotak sub-materi)
                            </span>
                          </label>

                          <button
                            type="button"
                            onClick={() =>
                              handleAddSubTopic(
                                t.id,
                                subTopicList.length -
                                  1
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>
                              Tambah Baris
                            </span>
                          </button>
                        </div>

                        <div className="space-y-2">
                          {subTopicList.map(
                            (
                              sub,
                              subIdx
                            ) => (
                              <div
                                key={`${t.id}_sub_${subIdx}`}
                                className="flex items-center gap-2 bg-white border border-slate-200 focus-within:border-emerald-300 rounded-xl px-3 py-1.5 transition-all"
                              >
                                <span className="text-[10px] font-bold text-slate-500 w-5 text-center shrink-0">
                                  {subIdx +
                                    1}
                                  .
                                </span>

                                <input
                                  type="text"
                                  value={
                                    sub
                                  }
                                  onChange={(
                                    e
                                  ) =>
                                    handleUpdateSubTopic(
                                      t.id,
                                      subIdx,
                                      e
                                        .target
                                        .value
                                    )
                                  }
                                  placeholder="Ketik poin sub-materi (contoh: Membaca arti, menghafal ayat, makna pokok...)"
                                  className="flex-1 bg-transparent text-xs text-slate-700 outline-none placeholder:text-slate-400 font-medium"
                                />

                                <button
                                  type="button"
                                  onClick={() =>
                                    handleAddSubTopic(
                                      t.id,
                                      subIdx
                                    )
                                  }
                                  className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 hover:text-slate-800 border border-emerald-200 transition-all cursor-pointer shrink-0"
                                  title="Tambah kotak sub-materi di bawahnya"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>

                                {subTopicList.length >
                                  1 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleRemoveSubTopic(
                                        t.id,
                                        subIdx
                                      )
                                    }
                                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-500 hover:text-rose-600 transition-all cursor-pointer shrink-0"
                                    title="Hapus baris sub-materi ini"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  );
                }
              )}
            </div>

            {/* MATERIAL INPUT */}
            <div className="pt-2 border-t border-slate-200">
              <EvaluationMaterialInput
                materials={
                  materials
                }
                onChange={
                  setMaterials
                }
                label="Lampiran Catatan / Dokumen Materi Tambahan Guru"
              />
            </div>
          </div>

          {/* ================================================== */}
          {/* GENERATE */}
          {/* ================================================== */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={
                isLoading ||
                totalCalculatedItems ===
                  0
              }
              onClick={
                handleGenerate
              }
              className="px-6 py-3 bg-gradient-to-r from-emerald-700 to-emerald-700 hover:from-emerald-800 hover:to-emerald-800 disabled:opacity-50 text-white font-black text-xs rounded-xl shadow-lg shadow-emerald-700/10 flex items-center gap-2 cursor-pointer transition-all"
            >
              <Sparkles className="w-4 h-4 animate-spin-slow" />

              <span>
                {isLoading
                  ? 'Sedang Menyusun Kisi-Kisi...'
                  : `Generate Draft Kisi-Kisi AI (${totalCalculatedItems} Soal)`}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* ====================================================== */}
      {/* STEP 2 */}
      {/* ====================================================== */}
      {currentStep === 2 &&
        activeBlueprint && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <span className="font-bold text-slate-800">
                  Mata Pelajaran:{' '}
                  <b className="text-emerald-700">
                    {
                      activeBlueprint.subjectName
                    }
                  </b>
                </span>

                <span className="text-slate-500">
                  |
                </span>

                <span className="text-slate-600">
                  Kelas:{' '}
                  <b>
                    {
                      activeBlueprint.className
                    }
                  </b>
                </span>

                <span className="text-slate-500">
                  |
                </span>

                <span className="text-slate-600">
                  Ujian:{' '}
                  <b>
                    {
                      activeBlueprint.examType
                    }
                  </b>
                </span>
              </div>

              <div className="text-[11px] text-slate-500 italic">
                * Guru dapat mengedit teks indikator, level kognitif, atau bentuk soal secara langsung pada tabel.
              </div>
            </div>

            {/* ================================================= */}
            {/* TABEL */}
            {/* ================================================= */}
            <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                    <th className="p-3 w-12 text-center">
                      No
                    </th>

                    <th className="p-3 w-44">
                      Materi Pokok / Bab
                    </th>

                    <th className="p-3 min-w-[220px]">
                      Indikator Soal
                    </th>

                    <th className="p-3 w-28 text-center">
                      Level Kognitif
                    </th>

                    <th className="p-3 w-28 text-center">
                      Bentuk Soal
                    </th>

                    <th className="p-3 w-20 text-center">
                      No. Soal
                    </th>

                    <th className="p-3 w-12 text-center">
                      Aksi
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200 text-slate-700">
                  {activeBlueprint.items.map(
                    (
                      item,
                      idx
                    ) => (
                      <tr
                        key={
                          item.id
                        }
                        className="hover:bg-slate-100 transition-all"
                      >
                        <td className="p-3 text-center font-bold text-slate-500">
                          {idx + 1}
                        </td>

                        <td className="p-2">
                          <input
                            type="text"
                            value={
                              item.material
                            }
                            onChange={(
                              e
                            ) =>
                              handleUpdateItem(
                                item.id,
                                'material',
                                e
                                  .target
                                  .value
                              )
                            }
                            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-medium outline-none transition-colors duration-150"
                          />
                        </td>

                        <td className="p-2">
                          <textarea
                            value={
                              item.indicator
                            }
                            onChange={(
                              e
                            ) =>
                              handleUpdateItem(
                                item.id,
                                'indicator',
                                e
                                  .target
                                  .value
                              )
                            }
                            rows={2}
                            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 outline-none resize-y"
                          />
                        </td>

                        <td className="p-2 text-center">
                          <select
                            value={
                              item.cognitiveLevel
                            }
                            onChange={(
                              e
                            ) =>
                              handleUpdateItem(
                                item.id,
                                'cognitiveLevel',
                                e
                                  .target
                                  .value as CognitiveLevel
                              )
                            }
                            className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-emerald-700 font-bold outline-none cursor-pointer"
                          >
                            <option value="C1">
                              C1 (Mengingat)
                            </option>

                            <option value="C2">
                              C2 (Memahami)
                            </option>

                            <option value="C3">
                              C3 (Menerapkan)
                            </option>

                            <option value="C4">
                              C4 (Menganalisis)
                            </option>

                            <option value="C5">
                              C5 (Mengevaluasi)
                            </option>

                            <option value="C6">
                              C6 (Mencipta)
                            </option>
                          </select>
                        </td>

                        <td className="p-2 text-center">
                          <select
                            value={
                              item.questionForm
                            }
                            onChange={(
                              e
                            ) =>
                              handleUpdateItem(
                                item.id,
                                'questionForm',
                                e
                                  .target
                                  .value as QuestionForm
                              )
                            }
                            className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-sky-700 font-bold outline-none cursor-pointer"
                          >
                            <option value="PG">
                              Pilihan Ganda
                            </option>

                            <option value="ISIAN">
                              Isian Singkat
                            </option>

                            <option value="URAIAN">
                              Uraian
                            </option>

                            <option value="ESSAY">
                              Essay
                            </option>

                            <option value="MENJODOHKAN">
                              Menjodohkan
                            </option>
                          </select>
                        </td>

                        <td className="p-2 text-center">
                          <input
                            type="text"
                            value={
                              item.questionNumber
                            }
                            onChange={(
                              e
                            ) =>
                              handleUpdateItem(
                                item.id,
                                'questionNumber',
                                e
                                  .target
                                  .value
                              )
                            }
                            className="w-16 mx-auto text-center bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs text-amber-700 font-bold outline-none transition-colors duration-150"
                          />
                        </td>

                        <td className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              handleDeleteItem(
                                item.id
                              )
                            }
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer transition-all"
                            title="Hapus baris"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>

            {/* ================================================= */}
            {/* ACTION BAR */}
            {/* ================================================= */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={
                  handleAddItem
                }
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all"
              >
                <Plus className="w-3.5 h-3.5" />
                + Tambah Baris Kisi-Kisi
              </button>

              {onSelectBlueprintForQuestions && (
                <button
                  type="button"
                  onClick={() => {
                    handleSave();

                    onSelectBlueprintForQuestions(
                      activeBlueprint
                    );
                  }}
                  className="px-5 py-2.5 bg-gradient-to-r from-emerald-700 to-emerald-700 hover:from-emerald-800 hover:to-emerald-800 text-white font-black text-xs rounded-xl shadow-lg shadow-emerald-700/20 flex items-center gap-2 cursor-pointer transition-all"
                >
                  <span>
                    Lanjut Buat Naskah Soal dari Kisi-Kisi Ini →
                  </span>
                </button>
              )}
            </div>
          </div>
        )}
    </div>
  );
};