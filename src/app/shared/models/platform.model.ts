export type GlobalRole = 'admin' | 'collaborator';

export type AnnotationMode =
  | 'object_detection'
  | 'image_segmentation'
  | 'image_classification'
  | 'keypoint_detection';

export type DataItemStatus =
  | 'uploaded'
  | 'pending_data_review'
  | 'rejected'
  | 'unannotated'
  | 'in_annotation'
  | 'pending_annotation_review'
  | 'changes_requested'
  | 'approved_for_dataset';

export interface UserSummary {
  id: string;
  email: string;
  username: string;
  full_name: string;
  role: GlobalRole;
  is_active: boolean;
  created_at: string;
}

export interface ProjectReferenceImage {
  id: string;
  file_name: string;
  original_file_name?: string;
  canonical_stem?: string;
  file_url: string;
  caption?: string;
  example_type: 'reference' | 'good' | 'avoid';
  created_at: string;
}

export interface ProjectHealth {
  readiness_score: number;
  health_status: 'not_started' | 'needs_attention' | 'in_progress' | 'dataset_ready';
  summary: string;
  total_items: number;
  pending_data_review: number;
  ready_to_label: number;
  pending_label_review: number;
  changes_requested: number;
  approved_items: number;
  rejected_items: number;
  total_annotations: number;
  covered_classes: number;
  total_classes: number;
  dataset_versions: number;
}

export interface ClassRadarMetric {
  class_id: string;
  class_name: string;
  class_color: string;
  annotation_count: number;
  image_count: number;
  approved_annotations: number;
  revision_hits: number;
  share_percent: number;
  imbalance_status: 'empty' | 'underrepresented' | 'balanced' | 'dominant';
  stability_score: number;
}

export interface ConfusionPair {
  class_a_id: string;
  class_a_name: string;
  class_a_color: string;
  class_b_id: string;
  class_b_name: string;
  class_b_color: string;
  co_occurrence_images: number;
  overlapping_pairs: number;
  max_iou: number;
  revision_count: number;
  severity: 'high' | 'medium' | 'low';
  summary: string;
}

export interface ClassRadar {
  project_id: string;
  total_annotations: number;
  total_annotated_images: number;
  balance_score: number;
  imbalance_ratio: number;
  zero_sample_classes: number;
  classes: ClassRadarMetric[];
  confusion_pairs: ConfusionPair[];
  alerts: string[];
}

export interface ProjectClass {
  id: string;
  name: string;
  color: string;
  description?: string;
  image_count?: number;
  reference_images?: ProjectReferenceImage[];
}

export interface ProjectMember {
  id: string;
  project_id?: string;
  project_name?: string;
  annotation_type?: AnnotationMode;
  user_id: string;
  full_name: string;
  username: string;
  email: string;
  role: 'admin' | 'collaborator';
  status: 'pending' | 'approved' | 'rejected';
  can_upload: boolean;
  access_code?: string;
  requested_at: string;
  joined_at?: string;
}

export interface ProjectUnlockResponse {
  project_id: string;
  project_name: string;
  unlock_token: string;
  expires_at: string;
}

export interface Project {
  id: string;
  name: string;
  slug: string;
  description: string;
  guidelines?: string;
  guideline_images?: ProjectReferenceImage[];
  annotation_type: AnnotationMode;
  status: string;
  owner_id: string;
  owner_name: string;
  my_access_status: 'approved' | 'pending' | 'rejected' | 'none';
  my_project_role: 'admin' | 'collaborator';
  my_can_upload?: boolean;
  requires_access_code?: boolean;
  classes: ProjectClass[];
  members?: ProjectMember[];
  member_count: number;
  pending_requests: number;
  health?: ProjectHealth;
  created_at: string;
  updated_at: string;
}

export interface QualityFlag {
  code: string;
  severity: 'error' | 'warning';
  message: string;
}

export interface DuplicateEvidence {
  id: string;
  file_name: string;
  original_file_name?: string;
  canonical_stem?: string;
  file_url: string;
  uploaded_by_name?: string;
  status: string;
  match_type: 'exact' | 'perceptual';
  similarity_percent: number;
  created_at?: string;
}

export interface QualityReport {
  has_warnings: boolean;
  overridden_by_uploader: boolean;
  sha256?: string;
  dhash?: string;
  blur_score: number;
  brightness: number;
  flags: QualityFlag[];
  matched_items: DuplicateEvidence[];
}

export interface DataItemFingerprint {
  id: string;
  file_name: string;
  original_file_name?: string;
  canonical_stem?: string;
  file_url: string;
  uploaded_by_name?: string;
  status: string;
  sha256: string;
  dhash: string;
  created_at: string;
}

export interface ClientUploadMeta {
  file_name: string;
  dhash?: string;
  width?: number;
  height?: number;
  blur_score: number;
  brightness: number;
  overridden_by_uploader: boolean;
  flags: QualityFlag[];
}

export interface BatchSampleItem {
  id: string;
  file_name: string;
  original_file_name?: string;
  canonical_stem?: string;
  file_url: string;
}

export type BatchStatus = 'pending_acceptance' | 'accepted' | 'in_progress' | 'completed';

export interface AnnotationBatch {
  id: string;
  project_id: string;
  project_name?: string;
  project_mode?: AnnotationMode;
  batch_number: number;
  title: string;
  notes?: string;
  assigned_by_id: string;
  assigned_by_name?: string;
  assignee_id: string;
  assignee_name: string;
  assignee_email?: string;
  item_count: number;
  status: BatchStatus;
  unannotated_count: number;
  in_annotation_count: number;
  pending_review_count: number;
  changes_requested_count: number;
  approved_count: number;
  sample_items: BatchSampleItem[];
  created_at: string;
  accepted_at?: string;
  completed_at?: string;
}

export interface CollaboratorWorkload {
  user_id: string;
  full_name: string;
  username: string;
  email: string;
  access_code?: string;
  pending_batches: number;
  active_images: number;
  completed_images: number;
}

export interface ProjectAssignmentOverview {
  project_id: string;
  project_name: string;
  unassigned_ready_count: number;
  first_unassigned_id?: string;
  collaborators: CollaboratorWorkload[];
  batches: AnnotationBatch[];
}

export interface DataItem {
  id: string;
  project_id: string;
  project_name?: string;
  project_mode?: AnnotationMode;
  uploaded_by_id: string;
  uploaded_by_name: string;
  uploaded_by_email?: string;
  file_name: string;
  original_file_name?: string;
  canonical_stem?: string;
  file_url: string;
  mime_type: string;
  file_size: number;
  width: number;
  height: number;
  status: DataItemStatus;
  quality_report?: QualityReport;
  data_review_note?: string;
  data_reviewed_by_name?: string;
  data_reviewed_at?: string;
  assigned_to_id?: string;
  assigned_to_name?: string;
  assignment_batch_id?: string;
  assignment_batch_number?: number;
  assignment_batch_title?: string;
  assignment_batch_status?: BatchStatus;
  assignment_batch_created_at?: string;
  assigned_at?: string;
  annotated_by_id?: string;
  annotated_by_name?: string;
  annotated_at?: string;
  annotation_review_note?: string;
  annotation_reviewed_by_name?: string;
  annotation_reviewed_at?: string;
  created_at: string;
  updated_at: string;
}

export interface DataItemEvent {
  id: string;
  data_item_id: string;
  actor_id: string;
  actor_name: string;
  actor_email?: string;
  actor_role: string;
  event_type: string;
  from_status?: string;
  to_status?: string;
  summary: string;
  details?: string;
  created_at: string;
}

export interface DataItemTimeline {
  data_item: DataItem;
  events: DataItemEvent[];
}

export interface Point2D {
  x: number;
  y: number;
}

export interface Keypoint2D {
  x: number;
  y: number;
  label?: string;
}

export interface BBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GeometryPayload {
  bbox?: BBox;
  polygon?: Point2D[];
  keypoints?: Keypoint2D[];
  classification?: boolean;
}

export interface AnnotationRecord {
  id: string;
  data_item_id: string;
  project_id: string;
  class_id: string;
  class_name: string;
  class_color: string;
  annotator_id: string;
  annotator_name?: string;
  mode: AnnotationMode;
  geometry: GeometryPayload;
  pixel_geometry?: GeometryPayload;
  notes?: string;
  created_at: string;
}

export interface DataItemWorkspace {
  data_item: DataItem;
  annotation_type: AnnotationMode;
  project_guidelines?: string;
  guideline_images?: ProjectReferenceImage[];
  classes: ProjectClass[];
  annotations: AnnotationRecord[];
}

export interface PendingAnnotationReviewItem {
  data_item: DataItem;
  annotation_type: AnnotationMode;
  classes: ProjectClass[];
  annotations: AnnotationRecord[];
}

export interface SplitConfig {
  train_percent: number;
  valid_percent: number;
  test_percent: number;
  shuffle: boolean;
}

export interface DatasetVersion {
  id: string;
  project_id: string;
  version_number: number;
  version_tag: string;
  notes?: string;
  created_by_id: string;
  created_by_name: string;
  item_count: number;
  annotation_count: number;
  train_percent: number;
  valid_percent: number;
  test_percent: number;
  train_count: number;
  valid_count: number;
  test_count: number;
  created_at: string;
}

export interface DatasetSummary {
  project_id: string;
  project_name: string;
  project_slug: string;
  annotation_type: AnnotationMode;
  approved_items: number;
  total_annotations: number;
  unreleased_items: number;
  latest_version?: string;
  versions: DatasetVersion[];
  classes: ProjectClass[];
  last_updated_at: string;
}

export interface DatasetItem {
  split?: 'train' | 'valid' | 'test';
  data_item: DataItem;
  annotations: AnnotationRecord[];
}

export interface DatasetDetail {
  project_id: string;
  project_name: string;
  project_slug?: string;
  annotation_type: AnnotationMode;
  version_tag?: string;
  split_config?: SplitConfig;
  created_at?: string;
  classes: ProjectClass[];
  items: DatasetItem[];
}

export interface DashboardSummary {
  total_projects: number;
  total_dataset_projects: number;
  total_data_items: number;
  pending_data_reviews: number;
  unannotated_items: number;
  pending_annotation_reviews: number;
  approved_dataset_items: number;
  total_collaborators: number;
}

export interface AvailableProject {
  id: string;
  name: string;
  description: string;
  annotation_type: AnnotationMode;
  status: string;
  member_count: number;
}

export interface MyActivityStats {
  total_uploaded: number;
  pending_data_review: number;
  approved_for_annotate: number;
  rejected_uploads: number;
  ready_to_annotate: number;
  annotated_by_me: number;
  pending_label_qa: number;
  changes_requested: number;
  approved_for_dataset: number;
}

export interface MyActivityEventItem {
  data_item_id: string;
  file_name: string;
  file_url?: string;
  item_status: string;
  from_status?: string;
  to_status?: string;
  details?: string;
  created_at: string;
}

export interface MyActivityEvent {
  id: string;
  data_item_id: string;
  project_id: string;
  project_name: string;
  item_file_name: string;
  item_status: string;
  actor_id: string;
  actor_name: string;
  actor_role: string;
  is_own_action: boolean;
  event_type: string;
  from_status?: string;
  to_status?: string;
  summary: string;
  details?: string;
  item_count: number;
  batch_id?: string;
  batch_title?: string;
  batch_items?: MyActivityEventItem[];
  created_at: string;
}

export interface MyActivity {
  memberships: ProjectMember[];
  stats: MyActivityStats;
  items: DataItem[];
  events: MyActivityEvent[];
}

export interface BulkActionResult {
  processed_count: number;
  action: string;
  items: DataItem[];
}

export interface AppNotification {
  id: string;
  user_id: string;
  project_id?: string | null;
  data_item_id?: string | null;
  batch_id?: string | null;
  actor_id?: string | null;
  actor_name?: string;
  type: string;
  title: string;
  message: string;
  action_url?: string;
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
}

export interface NotificationListResponse {
  unread_count: number;
  items: AppNotification[];
}
