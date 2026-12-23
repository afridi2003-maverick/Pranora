-- ============================================================
-- Index every foreign key, and pin search_path on privileged functions
--
-- Without these indexes, deleting a parent row or joining on it scans the whole
-- child table.
-- ============================================================

create index if not exists addresses_upazila_id_fk_idx on public.addresses (upazila_id);
create index if not exists addresses_user_id_fk_idx on public.addresses (user_id);
create index if not exists adopter_preferences_district_id_fk_idx on public.adopter_preferences (district_id);
create index if not exists adoption_applications_reviewed_by_fk_idx on public.adoption_applications (reviewed_by);
create index if not exists adoption_handovers_to_user_id_fk_idx on public.adoption_handovers (to_user_id);
create index if not exists adoption_listings_district_id_fk_idx on public.adoption_listings (district_id);
create index if not exists adoption_listings_upazila_id_fk_idx on public.adoption_listings (upazila_id);
create index if not exists animal_reports_reviewed_by_fk_idx on public.animal_reports (reviewed_by);
create index if not exists animal_reports_upazila_id_fk_idx on public.animal_reports (upazila_id);
create index if not exists app_release_config_updated_by_fk_idx on public.app_release_config (updated_by);
create index if not exists app_settings_updated_by_fk_idx on public.app_settings (updated_by);
create index if not exists articles_author_id_fk_idx on public.articles (author_id);
create index if not exists availability_exceptions_vet_id_fk_idx on public.availability_exceptions (vet_id);
create index if not exists availability_rules_vet_id_fk_idx on public.availability_rules (vet_id);
create index if not exists booking_reminders_user_id_fk_idx on public.booking_reminders (user_id);
create index if not exists bookings_address_id_fk_idx on public.bookings (address_id);
create index if not exists bookings_pet_id_fk_idx on public.bookings (pet_id);
create index if not exists bookings_provider_service_id_fk_idx on public.bookings (provider_service_id);
create index if not exists call_recording_consents_user_id_fk_idx on public.call_recording_consents (user_id);
create index if not exists call_sessions_initiated_by_user_id_fk_idx on public.call_sessions (initiated_by_user_id);
create index if not exists content_reports_moderator_id_fk_idx on public.content_reports (moderator_id);
create index if not exists districts_division_id_fk_idx on public.districts (division_id);
create index if not exists email_verifications_provider_id_fk_idx on public.email_verifications (provider_id);
create index if not exists invoices_order_id_fk_idx on public.invoices (order_id);
create index if not exists invoices_payment_id_fk_idx on public.invoices (payment_id);
create index if not exists invoices_provider_id_fk_idx on public.invoices (provider_id);
create index if not exists lost_found_sightings_reporter_user_id_fk_idx on public.lost_found_sightings (reporter_user_id);
create index if not exists medical_records_created_by_fk_idx on public.medical_records (created_by);
create index if not exists medical_records_rescue_case_id_fk_idx on public.medical_records (rescue_case_id);
create index if not exists online_consultations_booking_id_fk_idx on public.online_consultations (booking_id);
create index if not exists online_consultations_call_session_id_fk_idx on public.online_consultations (call_session_id);
create index if not exists online_consultations_pet_id_fk_idx on public.online_consultations (pet_id);
create index if not exists orders_address_id_fk_idx on public.orders (address_id);
create index if not exists payments_order_id_fk_idx on public.payments (order_id);
create index if not exists pet_documents_uploaded_by_fk_idx on public.pet_documents (uploaded_by);
create index if not exists pet_ownership_history_from_user_id_fk_idx on public.pet_ownership_history (from_user_id);
create index if not exists pet_ownership_history_to_user_id_fk_idx on public.pet_ownership_history (to_user_id);
create index if not exists pet_taxi_rides_pet_id_fk_idx on public.pet_taxi_rides (pet_id);
create index if not exists pet_weights_pet_id_fk_idx on public.pet_weights (pet_id);
create index if not exists pets_breed_id_fk_idx on public.pets (breed_id);
create index if not exists pets_rescue_case_id_fk_idx on public.pets (rescue_case_id);
create index if not exists pets_shelter_id_fk_idx on public.pets (shelter_id);
create index if not exists prescriptions_medical_record_id_fk_idx on public.prescriptions (medical_record_id);
create index if not exists profiles_district_id_fk_idx on public.profiles (district_id);
create index if not exists provider_documents_reviewed_by_fk_idx on public.provider_documents (reviewed_by);
create index if not exists provider_earnings_ledger_booking_id_fk_idx on public.provider_earnings_ledger (booking_id);
create index if not exists provider_earnings_ledger_payment_id_fk_idx on public.provider_earnings_ledger (payment_id);
create index if not exists provider_earnings_ledger_payout_id_fk_idx on public.provider_earnings_ledger (payout_id);
create index if not exists provider_payouts_processed_by_fk_idx on public.provider_payouts (processed_by);
create index if not exists provider_payouts_requested_by_fk_idx on public.provider_payouts (requested_by);
create index if not exists reminders_vaccination_id_fk_idx on public.reminders (vaccination_id);
create index if not exists rescue_assignments_assigned_by_fk_idx on public.rescue_assignments (assigned_by);
create index if not exists rescuer_profiles_district_id_fk_idx on public.rescuer_profiles (district_id);
create index if not exists reviews_vet_id_fk_idx on public.reviews (vet_id);
create index if not exists sitters_user_id_fk_idx on public.sitters (user_id);
create index if not exists sitting_bookings_pet_id_fk_idx on public.sitting_bookings (pet_id);
create index if not exists trainers_user_id_fk_idx on public.trainers (user_id);
create index if not exists training_bookings_pet_id_fk_idx on public.training_bookings (pet_id);
create index if not exists upazilas_district_id_fk_idx on public.upazilas (district_id);
create index if not exists user_roles_verified_by_fk_idx on public.user_roles (verified_by);
create index if not exists vaccinations_given_by_vet_id_fk_idx on public.vaccinations (given_by_vet_id);
create index if not exists vaccinations_template_id_fk_idx on public.vaccinations (template_id);

do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.prosecdef
      and p.proconfig is null
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('alter function %s set search_path = public', f);
  end loop;
end;
$$;
