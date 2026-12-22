--
-- PostgreSQL database dump
--

\restrict 0BjjMXYQp1Bd8bqXawLuFcoz5EKJpBSzupqB4NYox9ZZiTz6f44pr7fqrMN2Un3

-- Dumped from database version 17.4
-- Dumped by pg_dump version 18.1

-- Started on 2026-12-21 18:05:04

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- TOC entry 2 (class 3079 OID 27563)
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- TOC entry 5404 (class 0 OID 0)
-- Dependencies: 2
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION pgcrypto IS 'cryptographic functions';


--
-- TOC entry 963 (class 1247 OID 28596)
-- Name: character_type; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.character_type AS ENUM (
    'pc',
    'mpc'
);


ALTER TYPE public.character_type OWNER TO postgres;

--
-- TOC entry 960 (class 1247 OID 28586)
-- Name: location_level; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.location_level AS ENUM (
    'country',
    'region',
    'city',
    'location'
);


ALTER TYPE public.location_level OWNER TO postgres;

--
-- TOC entry 957 (class 1247 OID 28578)
-- Name: note_visibility; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.note_visibility AS ENUM (
    'private',
    'all_players',
    'group'
);


ALTER TYPE public.note_visibility OWNER TO postgres;

--
-- TOC entry 966 (class 1247 OID 28602)
-- Name: npc_gender; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.npc_gender AS ENUM (
    'male',
    'female',
    'other'
);


ALTER TYPE public.npc_gender OWNER TO postgres;

--
-- TOC entry 954 (class 1247 OID 28570)
-- Name: participant_status; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.participant_status AS ENUM (
    'pending',
    'approved',
    'rejected'
);


ALTER TYPE public.participant_status OWNER TO postgres;

--
-- TOC entry 951 (class 1247 OID 28565)
-- Name: user_role; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.user_role AS ENUM (
    'master',
    'player'
);


ALTER TYPE public.user_role OWNER TO postgres;

--
-- TOC entry 327 (class 1255 OID 33196)
-- Name: check_location_parent_level(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.check_location_parent_level() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    parent_level location_level;
BEGIN
    -- Если parent_id NULL, пропускаем проверку (непривязанная локация)
    IF NEW.parent_id IS NULL THEN
        RETURN NEW;
    END IF;
    
    -- Получаем уровень родителя
    SELECT level INTO parent_level 
    FROM locations 
    WHERE id = NEW.parent_id;
    
    -- Если родитель не найден, пропускаем (возможно, он будет добавлен позже)
    IF parent_level IS NULL THEN
        RETURN NEW;
    END IF;
    
    -- Проверяем иерархию: родитель должен быть старше или равен ребенку
    -- country (старший) > region > city > location (младший)
    CASE NEW.level
        WHEN 'country' THEN
            -- Страна может иметь только страну как родителя
            IF parent_level != 'country' THEN
                RAISE EXCEPTION 'Страна не может иметь родителя уровня %', parent_level;
            END IF;
        WHEN 'region' THEN
            -- Регион может иметь страну или регион как родителя
            IF parent_level NOT IN ('country', 'region') THEN
                RAISE EXCEPTION 'Регион не может иметь родителя уровня %', parent_level;
            END IF;
        WHEN 'city' THEN
            -- Город может иметь страну, регион или город как родителя
            IF parent_level NOT IN ('country', 'region', 'city') THEN
                RAISE EXCEPTION 'Город не может иметь родителя уровня %', parent_level;
            END IF;
        WHEN 'location' THEN
            -- Локация может иметь любого родителя
            NULL;
    END CASE;
    
    RETURN NEW;
END;
$$;


ALTER FUNCTION public.check_location_parent_level() OWNER TO postgres;

--
-- TOC entry 322 (class 1255 OID 29019)
-- Name: fn_acquire_map_draw_lock(integer, text); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_acquire_map_draw_lock(p_map_id integer, p_layer text) RETURNS boolean
    LANGUAGE plpgsql
    AS $$
BEGIN
    RETURN pg_try_advisory_lock(hashtext('map_layer:' || p_map_id || ':' || p_layer));
END;
$$;


ALTER FUNCTION public.fn_acquire_map_draw_lock(p_map_id integer, p_layer text) OWNER TO postgres;

--
-- TOC entry 316 (class 1255 OID 27560)
-- Name: fn_auto_calculate_level_from_xp(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_auto_calculate_level_from_xp() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_xp INT;
    v_level SMALLINT;
BEGIN
    v_xp := (NEW.stats->>'xp')::INT;
    
    IF v_xp IS NOT NULL THEN
        v_level := fn_dnd_level_from_xp(v_xp);
        NEW.stats := jsonb_set(NEW.stats, '{level}', to_jsonb(v_level));
    END IF;
    
    RETURN NEW;
END;
$$;


ALTER FUNCTION public.fn_auto_calculate_level_from_xp() OWNER TO postgres;

--
-- TOC entry 331 (class 1255 OID 33179)
-- Name: fn_can_see_campaign(integer, integer); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_can_see_campaign(p_campaign_id integer, p_user_id integer) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM campaigns c
        JOIN worlds w ON w.id = c.world_id
        WHERE c.id = p_campaign_id
          AND w.owner_id = p_user_id
    )
    OR EXISTS (
        SELECT 1 FROM campaign_participants
        WHERE campaign_id = p_campaign_id
          AND user_id = p_user_id
          AND status = 'approved'
    );
END;
$$;


ALTER FUNCTION public.fn_can_see_campaign(p_campaign_id integer, p_user_id integer) OWNER TO postgres;

--
-- TOC entry 328 (class 1255 OID 33178)
-- Name: fn_can_see_world(integer, integer); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_can_see_world(p_world_id integer, p_user_id integer) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM worlds WHERE id = p_world_id AND owner_id = p_user_id
    )
    OR EXISTS (
        SELECT 1 FROM campaigns c
        JOIN campaign_participants cp ON cp.campaign_id = c.id
        WHERE c.world_id = p_world_id
          AND cp.user_id = p_user_id
          AND cp.status = 'approved'
    );
END;
$$;


ALTER FUNCTION public.fn_can_see_world(p_world_id integer, p_user_id integer) OWNER TO postgres;

--
-- TOC entry 299 (class 1255 OID 27551)
-- Name: fn_check_character_world_match(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_check_character_world_match() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_char_world_id INT;
    v_camp_world_id INT;
BEGIN
    SELECT world_id INTO v_char_world_id
    FROM characters WHERE id = NEW.character_id;

    SELECT world_id INTO v_camp_world_id
    FROM campaigns WHERE id = NEW.campaign_id;

    IF v_char_world_id IS DISTINCT FROM v_camp_world_id THEN
        RAISE EXCEPTION 'Мир персонажа и мир кампании не совпадают';
    END IF;

    RETURN NEW;
END;
$$;


ALTER FUNCTION public.fn_check_character_world_match() OWNER TO postgres;

--
-- TOC entry 313 (class 1255 OID 27555)
-- Name: fn_check_location_world_match(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_check_location_world_match() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_parent_world_id INT;
BEGIN
    IF NEW.parent_id IS NOT NULL THEN
        SELECT world_id INTO v_parent_world_id
        FROM locations WHERE id = NEW.parent_id;

        IF v_parent_world_id IS DISTINCT FROM NEW.world_id THEN
            RAISE EXCEPTION 'Родительская локация должна принадлежать тому же миру';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;


ALTER FUNCTION public.fn_check_location_world_match() OWNER TO postgres;

--
-- TOC entry 300 (class 1255 OID 27553)
-- Name: fn_check_participant_approved(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_check_participant_approved() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_status participant_status;
BEGIN
    SELECT status INTO v_status
    FROM campaign_participants
    WHERE campaign_id = NEW.campaign_id
      AND user_id = NEW.user_id;

    IF v_status IS NULL THEN
        RAISE EXCEPTION 'Пользователь не является участником кампании';
    END IF;

    IF v_status != 'approved' THEN
        RAISE EXCEPTION 'Участник кампании не одобрен мастером';
    END IF;

    RETURN NEW;
END;
$$;


ALTER FUNCTION public.fn_check_participant_approved() OWNER TO postgres;

--
-- TOC entry 321 (class 1255 OID 28121)
-- Name: fn_creatures_search_vector_update(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_creatures_search_vector_update() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.search_vector :=
        setweight(to_tsvector('russian', COALESCE(NEW.name, '')), 'A') ||
        setweight(to_tsvector('russian', COALESCE(NEW.type, '')), 'B') ||
        setweight(to_tsvector('russian', COALESCE(NEW.description, '')), 'C');
    RETURN NEW;
END;
$$;


ALTER FUNCTION public.fn_creatures_search_vector_update() OWNER TO postgres;

--
-- TOC entry 314 (class 1255 OID 27557)
-- Name: fn_deactivate_other_maps(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_deactivate_other_maps() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF NEW.is_active = TRUE THEN
        UPDATE maps
        SET is_active = FALSE,
            updated_at = CURRENT_TIMESTAMP
        WHERE campaign_id = NEW.campaign_id
          AND id != NEW.id
          AND is_active = TRUE;
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION public.fn_deactivate_other_maps() OWNER TO postgres;

--
-- TOC entry 315 (class 1255 OID 27559)
-- Name: fn_dnd_level_from_xp(integer); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_dnd_level_from_xp(xp integer) RETURNS smallint
    LANGUAGE plpgsql IMMUTABLE
    AS $$
BEGIN
    IF xp IS NULL OR xp < 0 THEN
        RETURN NULL;
    END IF;
    
    RETURN CASE
        WHEN xp >= 355000 THEN 20
        WHEN xp >= 305000 THEN 19
        WHEN xp >= 265000 THEN 18
        WHEN xp >= 225000 THEN 17
        WHEN xp >= 195000 THEN 16
        WHEN xp >= 165000 THEN 15
        WHEN xp >= 140000 THEN 14
        WHEN xp >= 120000 THEN 13
        WHEN xp >= 100000 THEN 12
        WHEN xp >= 85000 THEN 11
        WHEN xp >= 64000 THEN 10
        WHEN xp >= 48000 THEN 9
        WHEN xp >= 34000 THEN 8
        WHEN xp >= 23000 THEN 7
        WHEN xp >= 14000 THEN 6
        WHEN xp >= 6500 THEN 5
        WHEN xp >= 1400 THEN 4
        WHEN xp >= 400 THEN 3
        WHEN xp >= 300 THEN 2
        ELSE 1
    END;
END;
$$;


ALTER FUNCTION public.fn_dnd_level_from_xp(xp integer) OWNER TO postgres;

--
-- TOC entry 326 (class 1255 OID 33177)
-- Name: fn_is_approved_participant(integer, integer); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_is_approved_participant(p_campaign_id integer, p_user_id integer) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM campaign_participants
        WHERE campaign_id = p_campaign_id
          AND user_id = p_user_id
          AND status = 'approved'
    );
END;
$$;


ALTER FUNCTION public.fn_is_approved_participant(p_campaign_id integer, p_user_id integer) OWNER TO postgres;

--
-- TOC entry 329 (class 1255 OID 33176)
-- Name: fn_is_campaign_owner(integer, integer); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_is_campaign_owner(p_campaign_id integer, p_user_id integer) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM campaigns c
        JOIN worlds w ON w.id = c.world_id
        WHERE c.id = p_campaign_id
          AND w.owner_id = p_user_id
    );
END;
$$;


ALTER FUNCTION public.fn_is_campaign_owner(p_campaign_id integer, p_user_id integer) OWNER TO postgres;

--
-- TOC entry 330 (class 1255 OID 33175)
-- Name: fn_is_world_owner(integer, integer); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_is_world_owner(p_world_id integer, p_user_id integer) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM worlds
        WHERE id = p_world_id
          AND owner_id = p_user_id
    );
END;
$$;


ALTER FUNCTION public.fn_is_world_owner(p_world_id integer, p_user_id integer) OWNER TO postgres;

--
-- TOC entry 325 (class 1255 OID 32850)
-- Name: fn_is_world_participant(integer, integer); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_is_world_participant(p_world_id integer, p_user_id integer) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1
        FROM campaigns c
        JOIN campaign_participants cp ON cp.campaign_id = c.id
        WHERE c.world_id = p_world_id
          AND cp.user_id = p_user_id
          AND cp.status = 'approved'
    );
END;
$$;


ALTER FUNCTION public.fn_is_world_participant(p_world_id integer, p_user_id integer) OWNER TO postgres;

--
-- TOC entry 324 (class 1255 OID 32845)
-- Name: fn_join_campaign_by_code(character varying, integer); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_join_campaign_by_code(p_access_code character varying, p_user_id integer) RETURNS TABLE(success boolean, campaign_id integer, campaign_name character varying, message text)
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
    v_campaign RECORD;
    v_existing_status participant_status;
BEGIN
    -- Ищем кампанию по коду (явный квалификатор c.)
    SELECT c.id, c.name INTO v_campaign
    FROM campaigns c
    WHERE c.access_code = p_access_code;

    IF v_campaign IS NULL THEN
        RETURN QUERY SELECT FALSE, NULL::INT, NULL::VARCHAR, 'Неверный код доступа';
        RETURN;
    END IF;

    -- Проверяем существующую заявку (явные квалификаторы cp.)
    SELECT cp.status INTO v_existing_status
    FROM campaign_participants cp
    WHERE cp.campaign_id = v_campaign.id 
      AND cp.user_id = p_user_id;

    IF v_existing_status = 'approved' THEN
        RETURN QUERY SELECT FALSE, v_campaign.id, v_campaign.name, 
                     'Вы уже участник кампании';
        RETURN;
    ELSIF v_existing_status = 'pending' THEN
        RETURN QUERY SELECT FALSE, v_campaign.id, v_campaign.name, 
                     'Заявка уже отправлена, ожидает одобрения';
        RETURN;
    ELSIF v_existing_status = 'rejected' THEN
        UPDATE campaign_participants cp
        SET status = 'pending', joined_at = CURRENT_TIMESTAMP
        WHERE cp.campaign_id = v_campaign.id 
          AND cp.user_id = p_user_id;
    ELSE
        INSERT INTO campaign_participants (campaign_id, user_id, status)
        VALUES (v_campaign.id, p_user_id, 'pending');
    END IF;

    RETURN QUERY SELECT TRUE, v_campaign.id, v_campaign.name,
                 'Заявка отправлена. Ожидает одобрения мастера.';
END;
$$;


ALTER FUNCTION public.fn_join_campaign_by_code(p_access_code character varying, p_user_id integer) OWNER TO postgres;

--
-- TOC entry 317 (class 1255 OID 27562)
-- Name: fn_location_path(integer); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_location_path(location_id integer) RETURNS text
    LANGUAGE plpgsql STABLE
    AS $$
DECLARE
    v_path TEXT := '';
    v_current_id INT := location_id;
    v_name VARCHAR(100);
BEGIN
    WHILE v_current_id IS NOT NULL LOOP
        SELECT name, parent_id INTO v_name, v_current_id
        FROM locations WHERE id = v_current_id;
        
        v_path := v_name || CASE WHEN v_path = '' THEN '' ELSE ' / ' || v_path END;
    END LOOP;
    
    RETURN v_path;
END;
$$;


ALTER FUNCTION public.fn_location_path(location_id integer) OWNER TO postgres;

--
-- TOC entry 320 (class 1255 OID 28120)
-- Name: fn_locations_search_vector_update(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_locations_search_vector_update() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.search_vector :=
        setweight(to_tsvector('russian', COALESCE(NEW.name, '')), 'A') ||
        setweight(to_tsvector('russian', COALESCE(NEW.description, '')), 'B');
    RETURN NEW;
END;
$$;


ALTER FUNCTION public.fn_locations_search_vector_update() OWNER TO postgres;

--
-- TOC entry 298 (class 1255 OID 29014)
-- Name: fn_map_tokens_version_update(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_map_tokens_version_update() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.version = OLD.version + 1;
    RETURN NEW;
END;
$$;


ALTER FUNCTION public.fn_map_tokens_version_update() OWNER TO postgres;

--
-- TOC entry 319 (class 1255 OID 28119)
-- Name: fn_master_notes_search_vector_update(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_master_notes_search_vector_update() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.search_vector :=
        setweight(to_tsvector('russian', COALESCE(NEW.title, '')), 'A') ||
        setweight(to_tsvector('russian', COALESCE(NEW.content::text, '')), 'B');
    RETURN NEW;
END;
$$;


ALTER FUNCTION public.fn_master_notes_search_vector_update() OWNER TO postgres;

--
-- TOC entry 333 (class 1255 OID 33974)
-- Name: fn_move_player_map_token(integer, integer, integer, integer, numeric, numeric, integer); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_move_player_map_token(p_token_id integer, p_map_id integer, p_campaign_id integer, p_user_id integer, p_x numeric, p_y numeric, p_version integer) RETURNS TABLE(id integer, map_id integer, x numeric, y numeric, version integer)
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
    UPDATE map_tokens mt
    SET x = p_x, y = p_y
    WHERE mt.id = p_token_id
      AND mt.map_id = p_map_id
      AND mt.version = p_version
      AND p_x BETWEEN 0 AND 100
      AND p_y BETWEEN 0 AND 100
      AND mt.character_id IS NOT NULL
      AND EXISTS (
          SELECT 1
          FROM maps m
          JOIN character_assignments ca
            ON ca.character_id = mt.character_id
           AND ca.campaign_id = m.campaign_id
          JOIN campaign_participants cp
            ON cp.campaign_id = ca.campaign_id
           AND cp.user_id = ca.user_id
          WHERE m.id = mt.map_id
            AND m.campaign_id = p_campaign_id
            AND m.is_active = TRUE
            AND ca.user_id = p_user_id
            AND cp.status = 'approved'
      )
    RETURNING mt.id, mt.map_id, mt.x, mt.y, mt.version;
$$;


ALTER FUNCTION public.fn_move_player_map_token(p_token_id integer, p_map_id integer, p_campaign_id integer, p_user_id integer, p_x numeric, p_y numeric, p_version integer) OWNER TO postgres;

--
-- TOC entry 332 (class 1255 OID 29016)
-- Name: fn_notify_map_update(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_notify_map_update() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_map_id INTEGER;
    v_campaign_id INTEGER;
BEGIN
    IF TG_TABLE_NAME = 'map_tokens' THEN
        v_map_id := CASE
            WHEN TG_OP = 'DELETE' THEN OLD.map_id
            ELSE NEW.map_id
        END;

        SELECT campaign_id
        INTO v_campaign_id
        FROM maps
        WHERE id = v_map_id;

    ELSIF TG_TABLE_NAME = 'maps' THEN
        IF TG_OP = 'DELETE' THEN
            v_map_id := OLD.id;
            v_campaign_id := OLD.campaign_id;
        ELSE
            v_map_id := NEW.id;
            v_campaign_id := NEW.campaign_id;
        END IF;
    END IF;

    PERFORM pg_notify(
        'map_update',
        json_build_object(
            'table', TG_TABLE_NAME,
            'map_id', v_map_id,
            'campaign_id', v_campaign_id,
            'operation', TG_OP
        )::text
    );

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$$;


ALTER FUNCTION public.fn_notify_map_update() OWNER TO postgres;

--
-- TOC entry 318 (class 1255 OID 28118)
-- Name: fn_npcs_search_vector_update(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_npcs_search_vector_update() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.search_vector :=
        setweight(to_tsvector('russian', COALESCE(NEW.name, '')), 'A') ||
        setweight(to_tsvector('russian', COALESCE(NEW.race, '')), 'B') ||
        setweight(to_tsvector('russian', COALESCE(NEW.occupation, '')), 'C') ||
        setweight(to_tsvector('russian', COALESCE(NEW.description, '')), 'D');
    RETURN NEW;
END;
$$;


ALTER FUNCTION public.fn_npcs_search_vector_update() OWNER TO postgres;

--
-- TOC entry 302 (class 1255 OID 28104)
-- Name: fn_protect_builtin_content(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_protect_builtin_content() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF OLD.owner_id IS NULL THEN
        RAISE EXCEPTION 'Встроенные записи могут изменять только администраторы';
    END IF;
    RETURN OLD;
END;
$$;


ALTER FUNCTION public.fn_protect_builtin_content() OWNER TO postgres;

--
-- TOC entry 323 (class 1255 OID 29020)
-- Name: fn_release_map_draw_lock(integer, text); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_release_map_draw_lock(p_map_id integer, p_layer text) RETURNS boolean
    LANGUAGE plpgsql
    AS $$
BEGIN
    RETURN pg_advisory_unlock(hashtext('map_layer:' || p_map_id || ':' || p_layer));
END;
$$;


ALTER FUNCTION public.fn_release_map_draw_lock(p_map_id integer, p_layer text) OWNER TO postgres;

--
-- TOC entry 301 (class 1255 OID 27540)
-- Name: fn_update_timestamp(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_update_timestamp() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;


ALTER FUNCTION public.fn_update_timestamp() OWNER TO postgres;

--
-- TOC entry 287 (class 1255 OID 27600)
-- Name: fn_verify_password(character varying, text); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_verify_password(p_email character varying, p_password text) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
    v_stored_hash VARCHAR(255);
BEGIN
    SELECT password_hash INTO v_stored_hash
    FROM users WHERE email = p_email;

    IF v_stored_hash IS NULL THEN
        RETURN FALSE;
    END IF;

    RETURN v_stored_hash = crypt(p_password, v_stored_hash);
END;
$$;


ALTER FUNCTION public.fn_verify_password(p_email character varying, p_password text) OWNER TO postgres;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- TOC entry 226 (class 1259 OID 28668)
-- Name: campaign_participants; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.campaign_participants (
    campaign_id integer NOT NULL,
    user_id integer NOT NULL,
    status public.participant_status DEFAULT 'pending'::public.participant_status NOT NULL,
    joined_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.campaign_participants OWNER TO postgres;

--
-- TOC entry 255 (class 1259 OID 33284)
-- Name: campaign_visible_items; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.campaign_visible_items (
    campaign_id integer NOT NULL,
    item_id integer NOT NULL
);


ALTER TABLE public.campaign_visible_items OWNER TO postgres;

--
-- TOC entry 254 (class 1259 OID 33269)
-- Name: campaign_visible_locations; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.campaign_visible_locations (
    campaign_id integer NOT NULL,
    location_id integer NOT NULL
);


ALTER TABLE public.campaign_visible_locations OWNER TO postgres;

--
-- TOC entry 253 (class 1259 OID 33254)
-- Name: campaign_visible_npcs; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.campaign_visible_npcs (
    campaign_id integer NOT NULL,
    npc_id integer NOT NULL
);


ALTER TABLE public.campaign_visible_npcs OWNER TO postgres;

--
-- TOC entry 225 (class 1259 OID 28653)
-- Name: campaigns; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.campaigns (
    id integer NOT NULL,
    world_id integer NOT NULL,
    name character varying(100) NOT NULL,
    description text,
    start_date date,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    access_code character varying(10),
    is_session_active boolean DEFAULT false
);

ALTER TABLE ONLY public.campaigns FORCE ROW LEVEL SECURITY;


ALTER TABLE public.campaigns OWNER TO postgres;

--
-- TOC entry 224 (class 1259 OID 28652)
-- Name: campaigns_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.campaigns_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.campaigns_id_seq OWNER TO postgres;

--
-- TOC entry 5469 (class 0 OID 0)
-- Dependencies: 224
-- Name: campaigns_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.campaigns_id_seq OWNED BY public.campaigns.id;


--
-- TOC entry 245 (class 1259 OID 28896)
-- Name: character_assignments; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.character_assignments (
    character_id integer NOT NULL,
    campaign_id integer NOT NULL,
    user_id integer NOT NULL,
    assigned_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE ONLY public.character_assignments FORCE ROW LEVEL SECURITY;


ALTER TABLE public.character_assignments OWNER TO postgres;

--
-- TOC entry 244 (class 1259 OID 28871)
-- Name: characters; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.characters (
    id integer NOT NULL,
    world_id integer NOT NULL,
    type public.character_type NOT NULL,
    name character varying(100) NOT NULL,
    linked_npc_id integer,
    stats jsonb,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    race character varying(100),
    class character varying(100),
    level integer DEFAULT 1,
    image_path character varying(255)
);

ALTER TABLE ONLY public.characters FORCE ROW LEVEL SECURITY;


ALTER TABLE public.characters OWNER TO postgres;

--
-- TOC entry 243 (class 1259 OID 28870)
-- Name: characters_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.characters_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.characters_id_seq OWNER TO postgres;

--
-- TOC entry 5473 (class 0 OID 0)
-- Dependencies: 243
-- Name: characters_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.characters_id_seq OWNED BY public.characters.id;


--
-- TOC entry 238 (class 1259 OID 28802)
-- Name: creatures; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.creatures (
    id integer NOT NULL,
    world_id integer,
    owner_id integer,
    name character varying(100) NOT NULL,
    type character varying(50),
    image_path character varying(255),
    description text,
    stats jsonb,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    is_builtin boolean DEFAULT false
);

ALTER TABLE ONLY public.creatures FORCE ROW LEVEL SECURITY;


ALTER TABLE public.creatures OWNER TO postgres;

--
-- TOC entry 237 (class 1259 OID 28801)
-- Name: creatures_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.creatures_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.creatures_id_seq OWNER TO postgres;

--
-- TOC entry 5476 (class 0 OID 0)
-- Dependencies: 237
-- Name: creatures_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.creatures_id_seq OWNED BY public.creatures.id;


--
-- TOC entry 221 (class 1259 OID 28620)
-- Name: game_systems; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.game_systems (
    id integer NOT NULL,
    name character varying(40) NOT NULL,
    character_sheet_schema jsonb,
    creature_sheet_schema jsonb,
    item_schema jsonb
);


ALTER TABLE public.game_systems OWNER TO postgres;

--
-- TOC entry 220 (class 1259 OID 28619)
-- Name: game_systems_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.game_systems_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.game_systems_id_seq OWNER TO postgres;

--
-- TOC entry 5479 (class 0 OID 0)
-- Dependencies: 220
-- Name: game_systems_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.game_systems_id_seq OWNED BY public.game_systems.id;


--
-- TOC entry 240 (class 1259 OID 28826)
-- Name: items; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.items (
    id integer NOT NULL,
    world_id integer,
    owner_id integer,
    name character varying(100) NOT NULL,
    rarity character varying(50),
    image_path character varying(255),
    description text,
    is_visible_to_players boolean DEFAULT false,
    properties jsonb,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    is_builtin boolean DEFAULT false
);

ALTER TABLE ONLY public.items FORCE ROW LEVEL SECURITY;


ALTER TABLE public.items OWNER TO postgres;

--
-- TOC entry 239 (class 1259 OID 28825)
-- Name: items_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.items_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.items_id_seq OWNER TO postgres;

--
-- TOC entry 5482 (class 0 OID 0)
-- Dependencies: 239
-- Name: items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.items_id_seq OWNED BY public.items.id;


--
-- TOC entry 236 (class 1259 OID 28775)
-- Name: locations; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.locations (
    id integer NOT NULL,
    world_id integer NOT NULL,
    parent_id integer,
    level public.location_level NOT NULL,
    name character varying(100) NOT NULL,
    description text,
    is_visible_to_players boolean DEFAULT false,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    image_path character varying(255)
);

ALTER TABLE ONLY public.locations FORCE ROW LEVEL SECURITY;


ALTER TABLE public.locations OWNER TO postgres;

--
-- TOC entry 235 (class 1259 OID 28774)
-- Name: locations_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.locations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.locations_id_seq OWNER TO postgres;

--
-- TOC entry 5485 (class 0 OID 0)
-- Dependencies: 235
-- Name: locations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.locations_id_seq OWNED BY public.locations.id;


--
-- TOC entry 249 (class 1259 OID 28939)
-- Name: map_tokens; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.map_tokens (
    id integer NOT NULL,
    map_id integer NOT NULL,
    character_id integer,
    npc_id integer,
    creature_id integer,
    label character varying(100),
    image_path character varying(255),
    x numeric(7,2) NOT NULL,
    y numeric(7,2) NOT NULL,
    size numeric(5,2) NOT NULL,
    rotation numeric(5,2) DEFAULT 0,
    is_visible_to_players boolean DEFAULT false,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    version integer DEFAULT 1 NOT NULL,
    CONSTRAINT chk_token_reference CHECK ((((character_id IS NOT NULL) AND (npc_id IS NULL) AND (creature_id IS NULL)) OR ((character_id IS NULL) AND (npc_id IS NOT NULL) AND (creature_id IS NULL)) OR ((character_id IS NULL) AND (npc_id IS NULL) AND (creature_id IS NOT NULL)) OR ((character_id IS NULL) AND (npc_id IS NULL) AND (creature_id IS NULL))))
);

ALTER TABLE ONLY public.map_tokens FORCE ROW LEVEL SECURITY;


ALTER TABLE public.map_tokens OWNER TO postgres;

--
-- TOC entry 248 (class 1259 OID 28938)
-- Name: map_tokens_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.map_tokens_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.map_tokens_id_seq OWNER TO postgres;

--
-- TOC entry 5488 (class 0 OID 0)
-- Dependencies: 248
-- Name: map_tokens_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.map_tokens_id_seq OWNED BY public.map_tokens.id;


--
-- TOC entry 247 (class 1259 OID 28920)
-- Name: maps; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.maps (
    id integer NOT NULL,
    campaign_id integer NOT NULL,
    name character varying(100) NOT NULL,
    background_image_path character varying(255) NOT NULL,
    master_layer jsonb,
    drawing_layer jsonb,
    fog_of_war jsonb,
    is_active boolean DEFAULT false,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    version integer DEFAULT 1 NOT NULL
);

ALTER TABLE ONLY public.maps FORCE ROW LEVEL SECURITY;


ALTER TABLE public.maps OWNER TO postgres;

--
-- TOC entry 246 (class 1259 OID 28919)
-- Name: maps_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.maps_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.maps_id_seq OWNER TO postgres;

--
-- TOC entry 5491 (class 0 OID 0)
-- Dependencies: 246
-- Name: maps_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.maps_id_seq OWNED BY public.maps.id;


--
-- TOC entry 230 (class 1259 OID 28703)
-- Name: master_notes; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.master_notes (
    id integer NOT NULL,
    section_id integer NOT NULL,
    title character varying(200) NOT NULL,
    content jsonb,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE ONLY public.master_notes FORCE ROW LEVEL SECURITY;


ALTER TABLE public.master_notes OWNER TO postgres;

--
-- TOC entry 229 (class 1259 OID 28702)
-- Name: master_notes_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.master_notes_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.master_notes_id_seq OWNER TO postgres;

--
-- TOC entry 5494 (class 0 OID 0)
-- Dependencies: 229
-- Name: master_notes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.master_notes_id_seq OWNED BY public.master_notes.id;


--
-- TOC entry 228 (class 1259 OID 28688)
-- Name: note_sections; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.note_sections (
    id integer NOT NULL,
    campaign_id integer NOT NULL,
    name character varying(100) NOT NULL,
    sort_order smallint DEFAULT 0,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    tags jsonb DEFAULT '[]'::jsonb,
    visibility public.note_visibility DEFAULT 'private'::public.note_visibility NOT NULL
);

ALTER TABLE ONLY public.note_sections FORCE ROW LEVEL SECURITY;


ALTER TABLE public.note_sections OWNER TO postgres;

--
-- TOC entry 227 (class 1259 OID 28687)
-- Name: note_sections_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.note_sections_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.note_sections_id_seq OWNER TO postgres;

--
-- TOC entry 5497 (class 0 OID 0)
-- Dependencies: 227
-- Name: note_sections_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.note_sections_id_seq OWNED BY public.note_sections.id;


--
-- TOC entry 242 (class 1259 OID 28852)
-- Name: npcs; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.npcs (
    id integer NOT NULL,
    world_id integer NOT NULL,
    name character varying(100) NOT NULL,
    gender public.npc_gender,
    race character varying(50),
    occupation character varying(50),
    residence character varying(100),
    image_path character varying(255),
    description text,
    master_notes text,
    is_visible_to_players boolean DEFAULT false,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    linked_character_id integer
);

ALTER TABLE ONLY public.npcs FORCE ROW LEVEL SECURITY;


ALTER TABLE public.npcs OWNER TO postgres;

--
-- TOC entry 241 (class 1259 OID 28851)
-- Name: npcs_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.npcs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.npcs_id_seq OWNER TO postgres;

--
-- TOC entry 5500 (class 0 OID 0)
-- Dependencies: 241
-- Name: npcs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.npcs_id_seq OWNED BY public.npcs.id;


--
-- TOC entry 251 (class 1259 OID 28976)
-- Name: party_creatures; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.party_creatures (
    id integer NOT NULL,
    campaign_id integer NOT NULL,
    name character varying(100) NOT NULL,
    type character varying(50),
    hp smallint,
    ac smallint,
    vulnerabilities text,
    resistances text,
    description text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE ONLY public.party_creatures FORCE ROW LEVEL SECURITY;


ALTER TABLE public.party_creatures OWNER TO postgres;

--
-- TOC entry 250 (class 1259 OID 28975)
-- Name: party_creatures_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.party_creatures_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.party_creatures_id_seq OWNER TO postgres;

--
-- TOC entry 5503 (class 0 OID 0)
-- Dependencies: 250
-- Name: party_creatures_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.party_creatures_id_seq OWNED BY public.party_creatures.id;


--
-- TOC entry 232 (class 1259 OID 28737)
-- Name: party_note_sections; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.party_note_sections (
    id integer NOT NULL,
    campaign_id integer NOT NULL,
    name character varying(100) NOT NULL,
    sort_order smallint DEFAULT 0,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE ONLY public.party_note_sections FORCE ROW LEVEL SECURITY;


ALTER TABLE public.party_note_sections OWNER TO postgres;

--
-- TOC entry 231 (class 1259 OID 28736)
-- Name: party_note_sections_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.party_note_sections_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.party_note_sections_id_seq OWNER TO postgres;

--
-- TOC entry 5506 (class 0 OID 0)
-- Dependencies: 231
-- Name: party_note_sections_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.party_note_sections_id_seq OWNED BY public.party_note_sections.id;


--
-- TOC entry 234 (class 1259 OID 28752)
-- Name: party_notes; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.party_notes (
    id integer NOT NULL,
    section_id integer NOT NULL,
    author_id integer,
    title character varying(200) NOT NULL,
    content jsonb,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE ONLY public.party_notes FORCE ROW LEVEL SECURITY;


ALTER TABLE public.party_notes OWNER TO postgres;

--
-- TOC entry 233 (class 1259 OID 28751)
-- Name: party_notes_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.party_notes_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.party_notes_id_seq OWNER TO postgres;

--
-- TOC entry 5509 (class 0 OID 0)
-- Dependencies: 233
-- Name: party_notes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.party_notes_id_seq OWNED BY public.party_notes.id;


--
-- TOC entry 252 (class 1259 OID 33237)
-- Name: shared_section_access; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.shared_section_access (
    section_id integer NOT NULL,
    user_id integer NOT NULL,
    granted_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.shared_section_access OWNER TO postgres;

--
-- TOC entry 219 (class 1259 OID 28610)
-- Name: users; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.users (
    id integer NOT NULL,
    email character varying(100) NOT NULL,
    password_hash character varying(255) NOT NULL,
    role public.user_role NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.users OWNER TO postgres;

--
-- TOC entry 218 (class 1259 OID 28609)
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.users_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.users_id_seq OWNER TO postgres;

--
-- TOC entry 5513 (class 0 OID 0)
-- Dependencies: 218
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- TOC entry 258 (class 1259 OID 33962)
-- Name: v_player_active_map; Type: VIEW; Schema: public; Owner: postgres
--

CREATE VIEW public.v_player_active_map WITH (security_barrier='true') AS
 SELECT m.id,
    m.campaign_id,
    m.name,
    m.background_image_path,
    m.drawing_layer,
    m.fog_of_war,
    m.version
   FROM (public.maps m
     JOIN public.campaign_participants cp ON ((cp.campaign_id = m.campaign_id)))
  WHERE ((m.is_active = true) AND (cp.user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer) AND (cp.status = 'approved'::public.participant_status));


ALTER VIEW public.v_player_active_map OWNER TO postgres;

--
-- TOC entry 223 (class 1259 OID 28631)
-- Name: worlds; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.worlds (
    id integer NOT NULL,
    game_system_id integer NOT NULL,
    owner_id integer NOT NULL,
    name character varying(100) NOT NULL,
    description text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE ONLY public.worlds FORCE ROW LEVEL SECURITY;


ALTER TABLE public.worlds OWNER TO postgres;

--
-- TOC entry 256 (class 1259 OID 33315)
-- Name: v_player_campaigns; Type: VIEW; Schema: public; Owner: postgres
--

CREATE VIEW public.v_player_campaigns AS
 SELECT c.id,
    c.world_id,
    c.name,
    c.description,
    c.is_session_active,
    w.name AS world_name
   FROM ((public.campaigns c
     JOIN public.worlds w ON ((w.id = c.world_id)))
     JOIN public.campaign_participants cp ON (((cp.campaign_id = c.id) AND (cp.status = 'approved'::public.participant_status))))
  WHERE (cp.user_id = (current_setting('app.user_id'::text, true))::integer);


ALTER VIEW public.v_player_campaigns OWNER TO postgres;

--
-- TOC entry 259 (class 1259 OID 33967)
-- Name: v_player_map_tokens; Type: VIEW; Schema: public; Owner: postgres
--

CREATE VIEW public.v_player_map_tokens AS
 SELECT mt.id,
    mt.map_id,
    mt.x,
    mt.y,
    mt.size,
    mt.rotation,
    COALESCE(mt.image_path, ch.image_path, npc.image_path, cr.image_path) AS image_path,
    COALESCE(ch.name, npc.name, cr.name, mt.label) AS label,
    mt.character_id,
    mt.npc_id,
    mt.creature_id,
    mt.version
   FROM ((((public.map_tokens mt
     JOIN public.v_player_active_map pam ON ((pam.id = mt.map_id)))
     LEFT JOIN public.characters ch ON ((ch.id = mt.character_id)))
     LEFT JOIN public.npcs npc ON ((npc.id = mt.npc_id)))
     LEFT JOIN public.creatures cr ON ((cr.id = mt.creature_id)))
  WHERE ((mt.is_visible_to_players = true) OR (EXISTS ( SELECT 1
           FROM public.character_assignments ca
          WHERE ((ca.character_id = mt.character_id) AND (ca.campaign_id = pam.campaign_id) AND (ca.user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer)))));


ALTER VIEW public.v_player_map_tokens OWNER TO postgres;

--
-- TOC entry 257 (class 1259 OID 33320)
-- Name: v_player_session_status; Type: VIEW; Schema: public; Owner: postgres
--

CREATE VIEW public.v_player_session_status AS
 SELECT c.id AS campaign_id,
    c.name AS campaign_name,
    c.world_id,
    c.is_session_active
   FROM (public.campaigns c
     JOIN public.campaign_participants cp ON (((cp.campaign_id = c.id) AND (cp.status = 'approved'::public.participant_status))))
  WHERE (cp.user_id = (current_setting('app.user_id'::text, true))::integer);


ALTER VIEW public.v_player_session_status OWNER TO postgres;

--
-- TOC entry 222 (class 1259 OID 28630)
-- Name: worlds_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.worlds_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.worlds_id_seq OWNER TO postgres;

--
-- TOC entry 5520 (class 0 OID 0)
-- Dependencies: 222
-- Name: worlds_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.worlds_id_seq OWNED BY public.worlds.id;


--
-- TOC entry 5013 (class 2604 OID 28656)
-- Name: campaigns id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.campaigns ALTER COLUMN id SET DEFAULT nextval('public.campaigns_id_seq'::regclass);


--
-- TOC entry 5049 (class 2604 OID 28874)
-- Name: characters id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.characters ALTER COLUMN id SET DEFAULT nextval('public.characters_id_seq'::regclass);


--
-- TOC entry 5036 (class 2604 OID 28805)
-- Name: creatures id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.creatures ALTER COLUMN id SET DEFAULT nextval('public.creatures_id_seq'::regclass);


--
-- TOC entry 5010 (class 2604 OID 28623)
-- Name: game_systems id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.game_systems ALTER COLUMN id SET DEFAULT nextval('public.game_systems_id_seq'::regclass);


--
-- TOC entry 5040 (class 2604 OID 28829)
-- Name: items id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.items ALTER COLUMN id SET DEFAULT nextval('public.items_id_seq'::regclass);


--
-- TOC entry 5032 (class 2604 OID 28778)
-- Name: locations id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.locations ALTER COLUMN id SET DEFAULT nextval('public.locations_id_seq'::regclass);


--
-- TOC entry 5059 (class 2604 OID 28942)
-- Name: map_tokens id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.map_tokens ALTER COLUMN id SET DEFAULT nextval('public.map_tokens_id_seq'::regclass);


--
-- TOC entry 5054 (class 2604 OID 28923)
-- Name: maps id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.maps ALTER COLUMN id SET DEFAULT nextval('public.maps_id_seq'::regclass);


--
-- TOC entry 5023 (class 2604 OID 28706)
-- Name: master_notes id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.master_notes ALTER COLUMN id SET DEFAULT nextval('public.master_notes_id_seq'::regclass);


--
-- TOC entry 5018 (class 2604 OID 28691)
-- Name: note_sections id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.note_sections ALTER COLUMN id SET DEFAULT nextval('public.note_sections_id_seq'::regclass);


--
-- TOC entry 5045 (class 2604 OID 28855)
-- Name: npcs id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.npcs ALTER COLUMN id SET DEFAULT nextval('public.npcs_id_seq'::regclass);


--
-- TOC entry 5065 (class 2604 OID 28979)
-- Name: party_creatures id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.party_creatures ALTER COLUMN id SET DEFAULT nextval('public.party_creatures_id_seq'::regclass);


--
-- TOC entry 5026 (class 2604 OID 28740)
-- Name: party_note_sections id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.party_note_sections ALTER COLUMN id SET DEFAULT nextval('public.party_note_sections_id_seq'::regclass);


--
-- TOC entry 5029 (class 2604 OID 28755)
-- Name: party_notes id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.party_notes ALTER COLUMN id SET DEFAULT nextval('public.party_notes_id_seq'::regclass);


--
-- TOC entry 5008 (class 2604 OID 28613)
-- Name: users id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- TOC entry 5011 (class 2604 OID 28634)
-- Name: worlds id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.worlds ALTER COLUMN id SET DEFAULT nextval('public.worlds_id_seq'::regclass);


--
-- TOC entry 5088 (class 2606 OID 28674)
-- Name: campaign_participants campaign_participants_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.campaign_participants
    ADD CONSTRAINT campaign_participants_pkey PRIMARY KEY (campaign_id, user_id);


--
-- TOC entry 5155 (class 2606 OID 33288)
-- Name: campaign_visible_items campaign_visible_items_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.campaign_visible_items
    ADD CONSTRAINT campaign_visible_items_pkey PRIMARY KEY (campaign_id, item_id);


--
-- TOC entry 5153 (class 2606 OID 33273)
-- Name: campaign_visible_locations campaign_visible_locations_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.campaign_visible_locations
    ADD CONSTRAINT campaign_visible_locations_pkey PRIMARY KEY (campaign_id, location_id);


--
-- TOC entry 5151 (class 2606 OID 33258)
-- Name: campaign_visible_npcs campaign_visible_npcs_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.campaign_visible_npcs
    ADD CONSTRAINT campaign_visible_npcs_pkey PRIMARY KEY (campaign_id, npc_id);


--
-- TOC entry 5083 (class 2606 OID 32844)
-- Name: campaigns campaigns_access_code_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.campaigns
    ADD CONSTRAINT campaigns_access_code_key UNIQUE (access_code);


--
-- TOC entry 5085 (class 2606 OID 28661)
-- Name: campaigns campaigns_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.campaigns
    ADD CONSTRAINT campaigns_pkey PRIMARY KEY (id);


--
-- TOC entry 5130 (class 2606 OID 28901)
-- Name: character_assignments character_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.character_assignments
    ADD CONSTRAINT character_assignments_pkey PRIMARY KEY (character_id, campaign_id, user_id);


--
-- TOC entry 5125 (class 2606 OID 28881)
-- Name: characters characters_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.characters
    ADD CONSTRAINT characters_pkey PRIMARY KEY (id);


--
-- TOC entry 5110 (class 2606 OID 28811)
-- Name: creatures creatures_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.creatures
    ADD CONSTRAINT creatures_pkey PRIMARY KEY (id);


--
-- TOC entry 5075 (class 2606 OID 28629)
-- Name: game_systems game_systems_name_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.game_systems
    ADD CONSTRAINT game_systems_name_key UNIQUE (name);


--
-- TOC entry 5077 (class 2606 OID 28627)
-- Name: game_systems game_systems_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.game_systems
    ADD CONSTRAINT game_systems_pkey PRIMARY KEY (id);


--
-- TOC entry 5119 (class 2606 OID 28836)
-- Name: items items_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.items
    ADD CONSTRAINT items_pkey PRIMARY KEY (id);


--
-- TOC entry 5108 (class 2606 OID 28786)
-- Name: locations locations_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.locations
    ADD CONSTRAINT locations_pkey PRIMARY KEY (id);


--
-- TOC entry 5144 (class 2606 OID 28949)
-- Name: map_tokens map_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.map_tokens
    ADD CONSTRAINT map_tokens_pkey PRIMARY KEY (id);


--
-- TOC entry 5136 (class 2606 OID 28930)
-- Name: maps maps_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.maps
    ADD CONSTRAINT maps_pkey PRIMARY KEY (id);


--
-- TOC entry 5095 (class 2606 OID 28713)
-- Name: master_notes master_notes_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.master_notes
    ADD CONSTRAINT master_notes_pkey PRIMARY KEY (id);


--
-- TOC entry 5093 (class 2606 OID 28695)
-- Name: note_sections note_sections_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.note_sections
    ADD CONSTRAINT note_sections_pkey PRIMARY KEY (id);


--
-- TOC entry 5123 (class 2606 OID 28862)
-- Name: npcs npcs_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.npcs
    ADD CONSTRAINT npcs_pkey PRIMARY KEY (id);


--
-- TOC entry 5147 (class 2606 OID 28985)
-- Name: party_creatures party_creatures_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.party_creatures
    ADD CONSTRAINT party_creatures_pkey PRIMARY KEY (id);


--
-- TOC entry 5098 (class 2606 OID 28744)
-- Name: party_note_sections party_note_sections_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.party_note_sections
    ADD CONSTRAINT party_note_sections_pkey PRIMARY KEY (id);


--
-- TOC entry 5102 (class 2606 OID 28761)
-- Name: party_notes party_notes_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.party_notes
    ADD CONSTRAINT party_notes_pkey PRIMARY KEY (id);


--
-- TOC entry 5149 (class 2606 OID 33242)
-- Name: shared_section_access shared_section_access_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.shared_section_access
    ADD CONSTRAINT shared_section_access_pkey PRIMARY KEY (section_id, user_id);


--
-- TOC entry 5071 (class 2606 OID 28618)
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- TOC entry 5073 (class 2606 OID 28616)
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- TOC entry 5081 (class 2606 OID 28639)
-- Name: worlds worlds_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.worlds
    ADD CONSTRAINT worlds_pkey PRIMARY KEY (id);


--
-- TOC entry 5089 (class 1259 OID 28686)
-- Name: idx_campaign_participants_campaign_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_campaign_participants_campaign_status ON public.campaign_participants USING btree (campaign_id, status);


--
-- TOC entry 5090 (class 1259 OID 28685)
-- Name: idx_campaign_participants_user; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_campaign_participants_user ON public.campaign_participants USING btree (user_id);


--
-- TOC entry 5086 (class 1259 OID 28667)
-- Name: idx_campaigns_world; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_campaigns_world ON public.campaigns USING btree (world_id);


--
-- TOC entry 5131 (class 1259 OID 28917)
-- Name: idx_character_assignments_campaign; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_character_assignments_campaign ON public.character_assignments USING btree (campaign_id);


--
-- TOC entry 5132 (class 1259 OID 28918)
-- Name: idx_character_assignments_user; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_character_assignments_user ON public.character_assignments USING btree (user_id);


--
-- TOC entry 5126 (class 1259 OID 28893)
-- Name: idx_characters_npc; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_characters_npc ON public.characters USING btree (linked_npc_id);


--
-- TOC entry 5127 (class 1259 OID 28894)
-- Name: idx_characters_stats; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_characters_stats ON public.characters USING gin (stats);


--
-- TOC entry 5128 (class 1259 OID 28892)
-- Name: idx_characters_world; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_characters_world ON public.characters USING btree (world_id);


--
-- TOC entry 5111 (class 1259 OID 28823)
-- Name: idx_creatures_owner; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_creatures_owner ON public.creatures USING btree (owner_id);


--
-- TOC entry 5112 (class 1259 OID 28824)
-- Name: idx_creatures_stats; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_creatures_stats ON public.creatures USING gin (stats);


--
-- TOC entry 5113 (class 1259 OID 28822)
-- Name: idx_creatures_world; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_creatures_world ON public.creatures USING btree (world_id);


--
-- TOC entry 5114 (class 1259 OID 28848)
-- Name: idx_items_owner; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_items_owner ON public.items USING btree (owner_id);


--
-- TOC entry 5115 (class 1259 OID 28849)
-- Name: idx_items_properties; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_items_properties ON public.items USING gin (properties);


--
-- TOC entry 5116 (class 1259 OID 28847)
-- Name: idx_items_world; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_items_world ON public.items USING btree (world_id);


--
-- TOC entry 5117 (class 1259 OID 28850)
-- Name: idx_items_world_visible; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_items_world_visible ON public.items USING btree (world_id) WHERE (is_visible_to_players = true);


--
-- TOC entry 5103 (class 1259 OID 28798)
-- Name: idx_locations_parent; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_locations_parent ON public.locations USING btree (parent_id);


--
-- TOC entry 5104 (class 1259 OID 28797)
-- Name: idx_locations_world; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_locations_world ON public.locations USING btree (world_id);


--
-- TOC entry 5105 (class 1259 OID 28799)
-- Name: idx_locations_world_parent; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_locations_world_parent ON public.locations USING btree (world_id, parent_id);


--
-- TOC entry 5106 (class 1259 OID 28800)
-- Name: idx_locations_world_visible; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_locations_world_visible ON public.locations USING btree (world_id) WHERE (is_visible_to_players = true);


--
-- TOC entry 5137 (class 1259 OID 28971)
-- Name: idx_map_tokens_character; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_map_tokens_character ON public.map_tokens USING btree (character_id);


--
-- TOC entry 5138 (class 1259 OID 28973)
-- Name: idx_map_tokens_creature; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_map_tokens_creature ON public.map_tokens USING btree (creature_id);


--
-- TOC entry 5139 (class 1259 OID 28970)
-- Name: idx_map_tokens_map; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_map_tokens_map ON public.map_tokens USING btree (map_id);


--
-- TOC entry 5140 (class 1259 OID 28974)
-- Name: idx_map_tokens_map_visible; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_map_tokens_map_visible ON public.map_tokens USING btree (map_id, is_visible_to_players);


--
-- TOC entry 5141 (class 1259 OID 28972)
-- Name: idx_map_tokens_npc; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_map_tokens_npc ON public.map_tokens USING btree (npc_id);


--
-- TOC entry 5142 (class 1259 OID 29021)
-- Name: idx_map_tokens_version; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_map_tokens_version ON public.map_tokens USING btree (id, version);


--
-- TOC entry 5133 (class 1259 OID 28936)
-- Name: idx_maps_campaign; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_maps_campaign ON public.maps USING btree (campaign_id);


--
-- TOC entry 5134 (class 1259 OID 28937)
-- Name: idx_maps_single_active; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX idx_maps_single_active ON public.maps USING btree (campaign_id) WHERE (is_active = true);


--
-- TOC entry 5091 (class 1259 OID 28701)
-- Name: idx_note_sections_campaign; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_note_sections_campaign ON public.note_sections USING btree (campaign_id);


--
-- TOC entry 5120 (class 1259 OID 28868)
-- Name: idx_npcs_world; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_npcs_world ON public.npcs USING btree (world_id);


--
-- TOC entry 5121 (class 1259 OID 28869)
-- Name: idx_npcs_world_visible; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_npcs_world_visible ON public.npcs USING btree (world_id) WHERE (is_visible_to_players = true);


--
-- TOC entry 5145 (class 1259 OID 28991)
-- Name: idx_party_creatures_campaign; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_party_creatures_campaign ON public.party_creatures USING btree (campaign_id);


--
-- TOC entry 5096 (class 1259 OID 28750)
-- Name: idx_party_note_sections_campaign; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_party_note_sections_campaign ON public.party_note_sections USING btree (campaign_id);


--
-- TOC entry 5099 (class 1259 OID 28773)
-- Name: idx_party_notes_author; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_party_notes_author ON public.party_notes USING btree (author_id);


--
-- TOC entry 5100 (class 1259 OID 28772)
-- Name: idx_party_notes_section; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_party_notes_section ON public.party_notes USING btree (section_id);


--
-- TOC entry 5078 (class 1259 OID 28650)
-- Name: idx_worlds_game_system; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_worlds_game_system ON public.worlds USING btree (game_system_id);


--
-- TOC entry 5079 (class 1259 OID 28651)
-- Name: idx_worlds_owner; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_worlds_owner ON public.worlds USING btree (owner_id);


--
-- TOC entry 5193 (class 2620 OID 33197)
-- Name: locations check_location_parent_level_before_insert_update; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER check_location_parent_level_before_insert_update BEFORE INSERT OR UPDATE ON public.locations FOR EACH ROW EXECUTE FUNCTION public.check_location_parent_level();


--
-- TOC entry 5195 (class 2620 OID 29015)
-- Name: map_tokens trg_map_tokens_version; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_map_tokens_version BEFORE UPDATE ON public.map_tokens FOR EACH ROW EXECUTE FUNCTION public.fn_map_tokens_version_update();


--
-- TOC entry 5196 (class 2620 OID 29017)
-- Name: map_tokens trg_notify_map_tokens; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_notify_map_tokens AFTER INSERT OR DELETE OR UPDATE ON public.map_tokens FOR EACH ROW EXECUTE FUNCTION public.fn_notify_map_update();


--
-- TOC entry 5194 (class 2620 OID 29018)
-- Name: maps trg_notify_maps; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_notify_maps AFTER INSERT OR DELETE OR UPDATE ON public.maps FOR EACH ROW EXECUTE FUNCTION public.fn_notify_map_update();


--
-- TOC entry 5159 (class 2606 OID 28675)
-- Name: campaign_participants campaign_participants_campaign_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.campaign_participants
    ADD CONSTRAINT campaign_participants_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;


--
-- TOC entry 5160 (class 2606 OID 28680)
-- Name: campaign_participants campaign_participants_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.campaign_participants
    ADD CONSTRAINT campaign_participants_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- TOC entry 5191 (class 2606 OID 33289)
-- Name: campaign_visible_items campaign_visible_items_campaign_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.campaign_visible_items
    ADD CONSTRAINT campaign_visible_items_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;


--
-- TOC entry 5192 (class 2606 OID 33294)
-- Name: campaign_visible_items campaign_visible_items_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.campaign_visible_items
    ADD CONSTRAINT campaign_visible_items_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.items(id) ON DELETE CASCADE;


--
-- TOC entry 5189 (class 2606 OID 33274)
-- Name: campaign_visible_locations campaign_visible_locations_campaign_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.campaign_visible_locations
    ADD CONSTRAINT campaign_visible_locations_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;


--
-- TOC entry 5190 (class 2606 OID 33279)
-- Name: campaign_visible_locations campaign_visible_locations_location_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.campaign_visible_locations
    ADD CONSTRAINT campaign_visible_locations_location_id_fkey FOREIGN KEY (location_id) REFERENCES public.locations(id) ON DELETE CASCADE;


--
-- TOC entry 5187 (class 2606 OID 33259)
-- Name: campaign_visible_npcs campaign_visible_npcs_campaign_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.campaign_visible_npcs
    ADD CONSTRAINT campaign_visible_npcs_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;


--
-- TOC entry 5188 (class 2606 OID 33264)
-- Name: campaign_visible_npcs campaign_visible_npcs_npc_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.campaign_visible_npcs
    ADD CONSTRAINT campaign_visible_npcs_npc_id_fkey FOREIGN KEY (npc_id) REFERENCES public.npcs(id) ON DELETE CASCADE;


--
-- TOC entry 5158 (class 2606 OID 28662)
-- Name: campaigns campaigns_world_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.campaigns
    ADD CONSTRAINT campaigns_world_id_fkey FOREIGN KEY (world_id) REFERENCES public.worlds(id) ON DELETE CASCADE;


--
-- TOC entry 5176 (class 2606 OID 28907)
-- Name: character_assignments character_assignments_campaign_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.character_assignments
    ADD CONSTRAINT character_assignments_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;


--
-- TOC entry 5177 (class 2606 OID 28902)
-- Name: character_assignments character_assignments_character_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.character_assignments
    ADD CONSTRAINT character_assignments_character_id_fkey FOREIGN KEY (character_id) REFERENCES public.characters(id) ON DELETE CASCADE;


--
-- TOC entry 5178 (class 2606 OID 28912)
-- Name: character_assignments character_assignments_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.character_assignments
    ADD CONSTRAINT character_assignments_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- TOC entry 5174 (class 2606 OID 28887)
-- Name: characters characters_linked_npc_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.characters
    ADD CONSTRAINT characters_linked_npc_id_fkey FOREIGN KEY (linked_npc_id) REFERENCES public.npcs(id) ON DELETE CASCADE;


--
-- TOC entry 5175 (class 2606 OID 28882)
-- Name: characters characters_world_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.characters
    ADD CONSTRAINT characters_world_id_fkey FOREIGN KEY (world_id) REFERENCES public.worlds(id) ON DELETE CASCADE;


--
-- TOC entry 5168 (class 2606 OID 28817)
-- Name: creatures creatures_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.creatures
    ADD CONSTRAINT creatures_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- TOC entry 5169 (class 2606 OID 28812)
-- Name: creatures creatures_world_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.creatures
    ADD CONSTRAINT creatures_world_id_fkey FOREIGN KEY (world_id) REFERENCES public.worlds(id) ON DELETE CASCADE;


--
-- TOC entry 5170 (class 2606 OID 28842)
-- Name: items items_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.items
    ADD CONSTRAINT items_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- TOC entry 5171 (class 2606 OID 28837)
-- Name: items items_world_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.items
    ADD CONSTRAINT items_world_id_fkey FOREIGN KEY (world_id) REFERENCES public.worlds(id) ON DELETE CASCADE;


--
-- TOC entry 5166 (class 2606 OID 28792)
-- Name: locations locations_parent_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.locations
    ADD CONSTRAINT locations_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES public.locations(id) ON DELETE SET NULL;


--
-- TOC entry 5167 (class 2606 OID 28787)
-- Name: locations locations_world_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.locations
    ADD CONSTRAINT locations_world_id_fkey FOREIGN KEY (world_id) REFERENCES public.worlds(id) ON DELETE CASCADE;


--
-- TOC entry 5180 (class 2606 OID 28955)
-- Name: map_tokens map_tokens_character_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.map_tokens
    ADD CONSTRAINT map_tokens_character_id_fkey FOREIGN KEY (character_id) REFERENCES public.characters(id) ON DELETE SET NULL;


--
-- TOC entry 5181 (class 2606 OID 28965)
-- Name: map_tokens map_tokens_creature_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.map_tokens
    ADD CONSTRAINT map_tokens_creature_id_fkey FOREIGN KEY (creature_id) REFERENCES public.creatures(id) ON DELETE SET NULL;


--
-- TOC entry 5182 (class 2606 OID 28950)
-- Name: map_tokens map_tokens_map_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.map_tokens
    ADD CONSTRAINT map_tokens_map_id_fkey FOREIGN KEY (map_id) REFERENCES public.maps(id) ON DELETE CASCADE;


--
-- TOC entry 5183 (class 2606 OID 28960)
-- Name: map_tokens map_tokens_npc_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.map_tokens
    ADD CONSTRAINT map_tokens_npc_id_fkey FOREIGN KEY (npc_id) REFERENCES public.npcs(id) ON DELETE SET NULL;


--
-- TOC entry 5179 (class 2606 OID 28931)
-- Name: maps maps_campaign_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.maps
    ADD CONSTRAINT maps_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;


--
-- TOC entry 5162 (class 2606 OID 28714)
-- Name: master_notes master_notes_section_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.master_notes
    ADD CONSTRAINT master_notes_section_id_fkey FOREIGN KEY (section_id) REFERENCES public.note_sections(id) ON DELETE CASCADE;


--
-- TOC entry 5161 (class 2606 OID 28696)
-- Name: note_sections note_sections_campaign_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.note_sections
    ADD CONSTRAINT note_sections_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;


--
-- TOC entry 5172 (class 2606 OID 33198)
-- Name: npcs npcs_linked_character_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.npcs
    ADD CONSTRAINT npcs_linked_character_id_fkey FOREIGN KEY (linked_character_id) REFERENCES public.characters(id) ON DELETE SET NULL;


--
-- TOC entry 5173 (class 2606 OID 28863)
-- Name: npcs npcs_world_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.npcs
    ADD CONSTRAINT npcs_world_id_fkey FOREIGN KEY (world_id) REFERENCES public.worlds(id) ON DELETE CASCADE;


--
-- TOC entry 5184 (class 2606 OID 28986)
-- Name: party_creatures party_creatures_campaign_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.party_creatures
    ADD CONSTRAINT party_creatures_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;


--
-- TOC entry 5163 (class 2606 OID 28745)
-- Name: party_note_sections party_note_sections_campaign_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.party_note_sections
    ADD CONSTRAINT party_note_sections_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;


--
-- TOC entry 5164 (class 2606 OID 28767)
-- Name: party_notes party_notes_author_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.party_notes
    ADD CONSTRAINT party_notes_author_id_fkey FOREIGN KEY (author_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- TOC entry 5165 (class 2606 OID 28762)
-- Name: party_notes party_notes_section_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.party_notes
    ADD CONSTRAINT party_notes_section_id_fkey FOREIGN KEY (section_id) REFERENCES public.party_note_sections(id) ON DELETE CASCADE;


--
-- TOC entry 5185 (class 2606 OID 33243)
-- Name: shared_section_access shared_section_access_section_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.shared_section_access
    ADD CONSTRAINT shared_section_access_section_id_fkey FOREIGN KEY (section_id) REFERENCES public.note_sections(id) ON DELETE CASCADE;


--
-- TOC entry 5186 (class 2606 OID 33248)
-- Name: shared_section_access shared_section_access_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.shared_section_access
    ADD CONSTRAINT shared_section_access_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- TOC entry 5156 (class 2606 OID 28640)
-- Name: worlds worlds_game_system_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.worlds
    ADD CONSTRAINT worlds_game_system_id_fkey FOREIGN KEY (game_system_id) REFERENCES public.game_systems(id);


--
-- TOC entry 5157 (class 2606 OID 28645)
-- Name: worlds worlds_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.worlds
    ADD CONSTRAINT worlds_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.users(id);


--
-- TOC entry 5348 (class 0 OID 28668)
-- Dependencies: 226
-- Name: campaign_participants; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.campaign_participants ENABLE ROW LEVEL SECURITY;

--
-- TOC entry 5397 (class 3256 OID 33191)
-- Name: campaign_participants campaign_participants_delete; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY campaign_participants_delete ON public.campaign_participants FOR DELETE USING (((user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer) OR public.fn_is_campaign_owner(campaign_id, (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer)));


--
-- TOC entry 5395 (class 3256 OID 33189)
-- Name: campaign_participants campaign_participants_insert; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY campaign_participants_insert ON public.campaign_participants FOR INSERT WITH CHECK ((user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer));


--
-- TOC entry 5373 (class 3256 OID 33157)
-- Name: campaign_participants campaign_participants_rls; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY campaign_participants_rls ON public.campaign_participants USING ((EXISTS ( SELECT 1
   FROM (public.campaigns c
     JOIN public.worlds w ON ((w.id = c.world_id)))
  WHERE ((c.id = campaign_participants.campaign_id) AND (w.owner_id = (current_setting('app.user_id'::text, true))::integer))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM (public.campaigns c
     JOIN public.worlds w ON ((w.id = c.world_id)))
  WHERE ((c.id = campaign_participants.campaign_id) AND (w.owner_id = (current_setting('app.user_id'::text, true))::integer)))));


--
-- TOC entry 5394 (class 3256 OID 33188)
-- Name: campaign_participants campaign_participants_select; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY campaign_participants_select ON public.campaign_participants FOR SELECT USING (((user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer) OR public.fn_is_campaign_owner(campaign_id, (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer)));


--
-- TOC entry 5396 (class 3256 OID 33190)
-- Name: campaign_participants campaign_participants_update; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY campaign_participants_update ON public.campaign_participants FOR UPDATE USING (public.fn_is_campaign_owner(campaign_id, (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer)) WITH CHECK (public.fn_is_campaign_owner(campaign_id, (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer));


--
-- TOC entry 5347 (class 0 OID 28653)
-- Dependencies: 225
-- Name: campaigns; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;

--
-- TOC entry 5393 (class 3256 OID 33187)
-- Name: campaigns campaigns_delete; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY campaigns_delete ON public.campaigns FOR DELETE USING (public.fn_is_campaign_owner(id, (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer));


--
-- TOC entry 5391 (class 3256 OID 33185)
-- Name: campaigns campaigns_insert; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY campaigns_insert ON public.campaigns FOR INSERT WITH CHECK (public.fn_is_world_owner(world_id, (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer));


--
-- TOC entry 5362 (class 3256 OID 33135)
-- Name: campaigns campaigns_rls; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY campaigns_rls ON public.campaigns USING ((EXISTS ( SELECT 1
   FROM public.worlds w
  WHERE ((w.id = campaigns.world_id) AND (w.owner_id = (current_setting('app.user_id'::text, true))::integer))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.worlds w
  WHERE ((w.id = campaigns.world_id) AND (w.owner_id = (current_setting('app.user_id'::text, true))::integer)))));


--
-- TOC entry 5390 (class 3256 OID 33184)
-- Name: campaigns campaigns_select; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY campaigns_select ON public.campaigns FOR SELECT USING (public.fn_can_see_campaign(id, (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer));


--
-- TOC entry 5392 (class 3256 OID 33186)
-- Name: campaigns campaigns_update; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY campaigns_update ON public.campaigns FOR UPDATE USING (public.fn_is_campaign_owner(id, (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer)) WITH CHECK (public.fn_is_campaign_owner(id, (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer));


--
-- TOC entry 5358 (class 0 OID 28896)
-- Dependencies: 245
-- Name: character_assignments; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.character_assignments ENABLE ROW LEVEL SECURITY;

--
-- TOC entry 5381 (class 3256 OID 33949)
-- Name: character_assignments character_assignments_player_select; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY character_assignments_player_select ON public.character_assignments FOR SELECT USING (((user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer) AND (EXISTS ( SELECT 1
   FROM public.campaign_participants cp
  WHERE ((cp.campaign_id = character_assignments.campaign_id) AND (cp.user_id = character_assignments.user_id) AND (cp.status = 'approved'::public.participant_status))))));


--
-- TOC entry 5374 (class 3256 OID 33159)
-- Name: character_assignments character_assignments_rls; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY character_assignments_rls ON public.character_assignments USING ((EXISTS ( SELECT 1
   FROM (public.campaigns c
     JOIN public.worlds w ON ((w.id = c.world_id)))
  WHERE ((c.id = character_assignments.campaign_id) AND (w.owner_id = (current_setting('app.user_id'::text, true))::integer))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM (public.campaigns c
     JOIN public.worlds w ON ((w.id = c.world_id)))
  WHERE ((c.id = character_assignments.campaign_id) AND (w.owner_id = (current_setting('app.user_id'::text, true))::integer)))));


--
-- TOC entry 5357 (class 0 OID 28871)
-- Dependencies: 244
-- Name: characters; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.characters ENABLE ROW LEVEL SECURITY;

--
-- TOC entry 5382 (class 3256 OID 33950)
-- Name: characters characters_player_select; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY characters_player_select ON public.characters FOR SELECT USING (((type = 'pc'::public.character_type) AND (EXISTS ( SELECT 1
   FROM ((public.character_assignments ca
     JOIN public.campaigns c ON ((c.id = ca.campaign_id)))
     JOIN public.campaign_participants cp ON (((cp.campaign_id = c.id) AND (cp.user_id = ca.user_id))))
  WHERE ((ca.character_id = characters.id) AND (c.world_id = characters.world_id) AND (ca.user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer) AND (cp.status = 'approved'::public.participant_status))))));


--
-- TOC entry 5368 (class 3256 OID 33150)
-- Name: characters characters_rls; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY characters_rls ON public.characters USING ((EXISTS ( SELECT 1
   FROM public.worlds w
  WHERE ((w.id = characters.world_id) AND (w.owner_id = (current_setting('app.user_id'::text, true))::integer))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.worlds w
  WHERE ((w.id = characters.world_id) AND (w.owner_id = (current_setting('app.user_id'::text, true))::integer)))));


--
-- TOC entry 5354 (class 0 OID 28802)
-- Dependencies: 238
-- Name: creatures; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.creatures ENABLE ROW LEVEL SECURITY;

--
-- TOC entry 5367 (class 3256 OID 33148)
-- Name: creatures creatures_rls; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY creatures_rls ON public.creatures USING (((world_id IS NULL) OR (EXISTS ( SELECT 1
   FROM public.worlds w
  WHERE ((w.id = creatures.world_id) AND (w.owner_id = (current_setting('app.user_id'::text, true))::integer)))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.worlds w
  WHERE ((w.id = creatures.world_id) AND (w.owner_id = (current_setting('app.user_id'::text, true))::integer)))));


--
-- TOC entry 5355 (class 0 OID 28826)
-- Dependencies: 240
-- Name: items; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;

--
-- TOC entry 5383 (class 3256 OID 33952)
-- Name: items items_player_select; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY items_player_select ON public.items FOR SELECT USING ((EXISTS ( SELECT 1
   FROM (public.campaigns c
     JOIN public.campaign_participants cp ON ((cp.campaign_id = c.id)))
  WHERE ((c.world_id = items.world_id) AND (cp.user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer) AND (cp.status = 'approved'::public.participant_status) AND ((items.is_visible_to_players = true) OR (EXISTS ( SELECT 1
           FROM public.campaign_visible_items cvi
          WHERE ((cvi.campaign_id = c.id) AND (cvi.item_id = items.id)))))))));


--
-- TOC entry 5369 (class 3256 OID 33227)
-- Name: items items_rls; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY items_rls ON public.items USING (((world_id IS NULL) OR (EXISTS ( SELECT 1
   FROM public.worlds w
  WHERE ((w.id = items.world_id) AND (w.owner_id = (current_setting('app.user_id'::text, true))::integer))))));


--
-- TOC entry 5353 (class 0 OID 28775)
-- Dependencies: 236
-- Name: locations; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;

--
-- TOC entry 5384 (class 3256 OID 33954)
-- Name: locations locations_player_select; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY locations_player_select ON public.locations FOR SELECT USING ((EXISTS ( SELECT 1
   FROM (public.campaigns c
     JOIN public.campaign_participants cp ON ((cp.campaign_id = c.id)))
  WHERE ((c.world_id = locations.world_id) AND (cp.user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer) AND (cp.status = 'approved'::public.participant_status) AND ((locations.is_visible_to_players = true) OR (EXISTS ( SELECT 1
           FROM public.campaign_visible_locations cvl
          WHERE ((cvl.campaign_id = c.id) AND (cvl.location_id = locations.id)))))))));


--
-- TOC entry 5365 (class 3256 OID 33142)
-- Name: locations locations_rls; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY locations_rls ON public.locations USING ((EXISTS ( SELECT 1
   FROM public.worlds w
  WHERE ((w.id = locations.world_id) AND (w.owner_id = (current_setting('app.user_id'::text, true))::integer))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.worlds w
  WHERE ((w.id = locations.world_id) AND (w.owner_id = (current_setting('app.user_id'::text, true))::integer)))));


--
-- TOC entry 5360 (class 0 OID 28939)
-- Dependencies: 249
-- Name: map_tokens; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.map_tokens ENABLE ROW LEVEL SECURITY;

--
-- TOC entry 5372 (class 3256 OID 33154)
-- Name: map_tokens map_tokens_rls; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY map_tokens_rls ON public.map_tokens USING ((EXISTS ( SELECT 1
   FROM ((public.maps m
     JOIN public.campaigns c ON ((c.id = m.campaign_id)))
     JOIN public.worlds w ON ((w.id = c.world_id)))
  WHERE ((m.id = map_tokens.map_id) AND (w.owner_id = (current_setting('app.user_id'::text, true))::integer))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ((public.maps m
     JOIN public.campaigns c ON ((c.id = m.campaign_id)))
     JOIN public.worlds w ON ((w.id = c.world_id)))
  WHERE ((m.id = map_tokens.map_id) AND (w.owner_id = (current_setting('app.user_id'::text, true))::integer)))));


--
-- TOC entry 5359 (class 0 OID 28920)
-- Dependencies: 247
-- Name: maps; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.maps ENABLE ROW LEVEL SECURITY;

--
-- TOC entry 5388 (class 3256 OID 33961)
-- Name: maps maps_player_select; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY maps_player_select ON public.maps FOR SELECT USING (((is_active = true) AND (EXISTS ( SELECT 1
   FROM public.campaign_participants cp
  WHERE ((cp.campaign_id = maps.campaign_id) AND (cp.user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer) AND (cp.status = 'approved'::public.participant_status))))));


--
-- TOC entry 5371 (class 3256 OID 33152)
-- Name: maps maps_rls; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY maps_rls ON public.maps USING ((EXISTS ( SELECT 1
   FROM (public.campaigns c
     JOIN public.worlds w ON ((w.id = c.world_id)))
  WHERE ((c.id = maps.campaign_id) AND (w.owner_id = (current_setting('app.user_id'::text, true))::integer))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM (public.campaigns c
     JOIN public.worlds w ON ((w.id = c.world_id)))
  WHERE ((c.id = maps.campaign_id) AND (w.owner_id = (current_setting('app.user_id'::text, true))::integer)))));


--
-- TOC entry 5350 (class 0 OID 28703)
-- Dependencies: 230
-- Name: master_notes; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.master_notes ENABLE ROW LEVEL SECURITY;

--
-- TOC entry 5385 (class 3256 OID 33956)
-- Name: master_notes master_notes_player_select; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY master_notes_player_select ON public.master_notes FOR SELECT USING ((EXISTS ( SELECT 1
   FROM (public.note_sections ns
     JOIN public.campaign_participants cp ON ((cp.campaign_id = ns.campaign_id)))
  WHERE ((ns.id = master_notes.section_id) AND (cp.user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer) AND (cp.status = 'approved'::public.participant_status) AND ((ns.visibility = 'all_players'::public.note_visibility) OR (EXISTS ( SELECT 1
           FROM public.shared_section_access ssa
          WHERE ((ssa.section_id = ns.id) AND (ssa.user_id = cp.user_id)))))))));


--
-- TOC entry 5364 (class 3256 OID 33139)
-- Name: master_notes master_notes_rls; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY master_notes_rls ON public.master_notes USING ((EXISTS ( SELECT 1
   FROM ((public.note_sections ns
     JOIN public.campaigns c ON ((c.id = ns.campaign_id)))
     JOIN public.worlds w ON ((w.id = c.world_id)))
  WHERE ((ns.id = master_notes.section_id) AND (w.owner_id = (current_setting('app.user_id'::text, true))::integer))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ((public.note_sections ns
     JOIN public.campaigns c ON ((c.id = ns.campaign_id)))
     JOIN public.worlds w ON ((w.id = c.world_id)))
  WHERE ((ns.id = master_notes.section_id) AND (w.owner_id = (current_setting('app.user_id'::text, true))::integer)))));


--
-- TOC entry 5370 (class 3256 OID 33253)
-- Name: master_notes master_notes_visibility; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY master_notes_visibility ON public.master_notes FOR SELECT TO role_app_player USING ((EXISTS ( SELECT 1
   FROM public.note_sections ns
  WHERE ((ns.id = master_notes.section_id) AND ((ns.visibility = 'all_players'::public.note_visibility) OR ((ns.visibility = 'group'::public.note_visibility) AND (EXISTS ( SELECT 1
           FROM public.shared_section_access ssa
          WHERE ((ssa.section_id = ns.id) AND (ssa.user_id = (current_setting('app.user_id'::text, true))::integer))))))))));


--
-- TOC entry 5349 (class 0 OID 28688)
-- Dependencies: 228
-- Name: note_sections; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.note_sections ENABLE ROW LEVEL SECURITY;

--
-- TOC entry 5386 (class 3256 OID 33958)
-- Name: note_sections note_sections_player_select; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY note_sections_player_select ON public.note_sections FOR SELECT USING (((EXISTS ( SELECT 1
   FROM public.campaign_participants cp
  WHERE ((cp.campaign_id = note_sections.campaign_id) AND (cp.user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer) AND (cp.status = 'approved'::public.participant_status)))) AND ((visibility = 'all_players'::public.note_visibility) OR (EXISTS ( SELECT 1
   FROM public.shared_section_access ssa
  WHERE ((ssa.section_id = note_sections.id) AND (ssa.user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer)))))));


--
-- TOC entry 5363 (class 3256 OID 33137)
-- Name: note_sections note_sections_rls; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY note_sections_rls ON public.note_sections USING ((EXISTS ( SELECT 1
   FROM (public.campaigns c
     JOIN public.worlds w ON ((w.id = c.world_id)))
  WHERE ((c.id = note_sections.campaign_id) AND (w.owner_id = (current_setting('app.user_id'::text, true))::integer))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM (public.campaigns c
     JOIN public.worlds w ON ((w.id = c.world_id)))
  WHERE ((c.id = note_sections.campaign_id) AND (w.owner_id = (current_setting('app.user_id'::text, true))::integer)))));


--
-- TOC entry 5356 (class 0 OID 28852)
-- Dependencies: 242
-- Name: npcs; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.npcs ENABLE ROW LEVEL SECURITY;

--
-- TOC entry 5387 (class 3256 OID 33959)
-- Name: npcs npcs_player_select; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY npcs_player_select ON public.npcs FOR SELECT USING ((EXISTS ( SELECT 1
   FROM (public.campaigns c
     JOIN public.campaign_participants cp ON ((cp.campaign_id = c.id)))
  WHERE ((c.world_id = npcs.world_id) AND (cp.user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer) AND (cp.status = 'approved'::public.participant_status) AND ((npcs.is_visible_to_players = true) OR (EXISTS ( SELECT 1
           FROM public.campaign_visible_npcs cvn
          WHERE ((cvn.campaign_id = c.id) AND (cvn.npc_id = npcs.id)))))))));


--
-- TOC entry 5366 (class 3256 OID 33144)
-- Name: npcs npcs_rls; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY npcs_rls ON public.npcs USING ((EXISTS ( SELECT 1
   FROM public.worlds w
  WHERE ((w.id = npcs.world_id) AND (w.owner_id = (current_setting('app.user_id'::text, true))::integer))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.worlds w
  WHERE ((w.id = npcs.world_id) AND (w.owner_id = (current_setting('app.user_id'::text, true))::integer)))));


--
-- TOC entry 5361 (class 0 OID 28976)
-- Dependencies: 251
-- Name: party_creatures; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.party_creatures ENABLE ROW LEVEL SECURITY;

--
-- TOC entry 5376 (class 3256 OID 33163)
-- Name: party_creatures party_creatures_rls; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY party_creatures_rls ON public.party_creatures USING ((EXISTS ( SELECT 1
   FROM public.campaign_participants cp
  WHERE ((cp.campaign_id = party_creatures.campaign_id) AND (cp.user_id = (current_setting('app.user_id'::text, true))::integer) AND (cp.status = 'approved'::public.participant_status))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.campaign_participants cp
  WHERE ((cp.campaign_id = party_creatures.campaign_id) AND (cp.user_id = (current_setting('app.user_id'::text, true))::integer) AND (cp.status = 'approved'::public.participant_status)))));


--
-- TOC entry 5351 (class 0 OID 28737)
-- Dependencies: 232
-- Name: party_note_sections; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.party_note_sections ENABLE ROW LEVEL SECURITY;

--
-- TOC entry 5377 (class 3256 OID 33165)
-- Name: party_note_sections party_note_sections_rls; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY party_note_sections_rls ON public.party_note_sections USING ((EXISTS ( SELECT 1
   FROM public.campaign_participants cp
  WHERE ((cp.campaign_id = party_note_sections.campaign_id) AND (cp.user_id = (current_setting('app.user_id'::text, true))::integer) AND (cp.status = 'approved'::public.participant_status))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.campaign_participants cp
  WHERE ((cp.campaign_id = party_note_sections.campaign_id) AND (cp.user_id = (current_setting('app.user_id'::text, true))::integer) AND (cp.status = 'approved'::public.participant_status)))));


--
-- TOC entry 5352 (class 0 OID 28752)
-- Dependencies: 234
-- Name: party_notes; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.party_notes ENABLE ROW LEVEL SECURITY;

--
-- TOC entry 5375 (class 3256 OID 33161)
-- Name: party_notes party_notes_rls; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY party_notes_rls ON public.party_notes USING ((EXISTS ( SELECT 1
   FROM (public.party_note_sections s
     JOIN public.campaign_participants cp ON ((cp.campaign_id = s.campaign_id)))
  WHERE ((s.id = party_notes.section_id) AND (cp.user_id = (current_setting('app.user_id'::text, true))::integer) AND (cp.status = 'approved'::public.participant_status))))) WITH CHECK (((author_id = (current_setting('app.user_id'::text, true))::integer) AND (EXISTS ( SELECT 1
   FROM (public.party_note_sections s
     JOIN public.campaign_participants cp ON ((cp.campaign_id = s.campaign_id)))
  WHERE ((s.id = party_notes.section_id) AND (cp.user_id = (current_setting('app.user_id'::text, true))::integer) AND (cp.status = 'approved'::public.participant_status))))));


--
-- TOC entry 5346 (class 0 OID 28631)
-- Dependencies: 223
-- Name: worlds; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.worlds ENABLE ROW LEVEL SECURITY;

--
-- TOC entry 5389 (class 3256 OID 33183)
-- Name: worlds worlds_delete; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY worlds_delete ON public.worlds FOR DELETE USING (public.fn_is_world_owner(id, (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer));


--
-- TOC entry 5378 (class 3256 OID 33181)
-- Name: worlds worlds_insert; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY worlds_insert ON public.worlds FOR INSERT WITH CHECK ((owner_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer));


--
-- TOC entry 5380 (class 3256 OID 33180)
-- Name: worlds worlds_select; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY worlds_select ON public.worlds FOR SELECT USING (((owner_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer) OR public.fn_can_see_world(id, (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer)));


--
-- TOC entry 5379 (class 3256 OID 33182)
-- Name: worlds worlds_update; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY worlds_update ON public.worlds FOR UPDATE USING (public.fn_is_world_owner(id, (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer)) WITH CHECK (public.fn_is_world_owner(id, (NULLIF(current_setting('app.user_id'::text, true), ''::text))::integer));


--
-- TOC entry 5403 (class 0 OID 0)
-- Dependencies: 6
-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: pg_database_owner
--

GRANT USAGE ON SCHEMA public TO role_app_master;
GRANT USAGE ON SCHEMA public TO role_app_player;
GRANT USAGE ON SCHEMA public TO role_app_anon;
GRANT USAGE ON SCHEMA public TO role_app_admin;


--
-- TOC entry 5405 (class 0 OID 0)
-- Dependencies: 295
-- Name: FUNCTION armor(bytea); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.armor(bytea) TO role_app_master;
GRANT ALL ON FUNCTION public.armor(bytea) TO role_app_player;
GRANT ALL ON FUNCTION public.armor(bytea) TO role_app_admin;
GRANT ALL ON FUNCTION public.armor(bytea) TO ttrpg_app;


--
-- TOC entry 5406 (class 0 OID 0)
-- Dependencies: 296
-- Name: FUNCTION armor(bytea, text[], text[]); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.armor(bytea, text[], text[]) TO role_app_master;
GRANT ALL ON FUNCTION public.armor(bytea, text[], text[]) TO role_app_player;
GRANT ALL ON FUNCTION public.armor(bytea, text[], text[]) TO role_app_admin;
GRANT ALL ON FUNCTION public.armor(bytea, text[], text[]) TO ttrpg_app;


--
-- TOC entry 5407 (class 0 OID 0)
-- Dependencies: 272
-- Name: FUNCTION crypt(text, text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.crypt(text, text) TO role_app_master;
GRANT ALL ON FUNCTION public.crypt(text, text) TO role_app_player;
GRANT ALL ON FUNCTION public.crypt(text, text) TO role_app_admin;
GRANT ALL ON FUNCTION public.crypt(text, text) TO ttrpg_app;


--
-- TOC entry 5408 (class 0 OID 0)
-- Dependencies: 297
-- Name: FUNCTION dearmor(text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.dearmor(text) TO role_app_master;
GRANT ALL ON FUNCTION public.dearmor(text) TO role_app_player;
GRANT ALL ON FUNCTION public.dearmor(text) TO role_app_admin;
GRANT ALL ON FUNCTION public.dearmor(text) TO ttrpg_app;


--
-- TOC entry 5409 (class 0 OID 0)
-- Dependencies: 277
-- Name: FUNCTION decrypt(bytea, bytea, text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.decrypt(bytea, bytea, text) TO role_app_master;
GRANT ALL ON FUNCTION public.decrypt(bytea, bytea, text) TO role_app_player;
GRANT ALL ON FUNCTION public.decrypt(bytea, bytea, text) TO role_app_admin;
GRANT ALL ON FUNCTION public.decrypt(bytea, bytea, text) TO ttrpg_app;


--
-- TOC entry 5410 (class 0 OID 0)
-- Dependencies: 279
-- Name: FUNCTION decrypt_iv(bytea, bytea, bytea, text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.decrypt_iv(bytea, bytea, bytea, text) TO role_app_master;
GRANT ALL ON FUNCTION public.decrypt_iv(bytea, bytea, bytea, text) TO role_app_player;
GRANT ALL ON FUNCTION public.decrypt_iv(bytea, bytea, bytea, text) TO role_app_admin;
GRANT ALL ON FUNCTION public.decrypt_iv(bytea, bytea, bytea, text) TO ttrpg_app;


--
-- TOC entry 5411 (class 0 OID 0)
-- Dependencies: 273
-- Name: FUNCTION digest(bytea, text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.digest(bytea, text) TO role_app_master;
GRANT ALL ON FUNCTION public.digest(bytea, text) TO role_app_player;
GRANT ALL ON FUNCTION public.digest(bytea, text) TO role_app_admin;
GRANT ALL ON FUNCTION public.digest(bytea, text) TO ttrpg_app;


--
-- TOC entry 5412 (class 0 OID 0)
-- Dependencies: 303
-- Name: FUNCTION digest(text, text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.digest(text, text) TO role_app_master;
GRANT ALL ON FUNCTION public.digest(text, text) TO role_app_player;
GRANT ALL ON FUNCTION public.digest(text, text) TO role_app_admin;
GRANT ALL ON FUNCTION public.digest(text, text) TO ttrpg_app;


--
-- TOC entry 5413 (class 0 OID 0)
-- Dependencies: 276
-- Name: FUNCTION encrypt(bytea, bytea, text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.encrypt(bytea, bytea, text) TO role_app_master;
GRANT ALL ON FUNCTION public.encrypt(bytea, bytea, text) TO role_app_player;
GRANT ALL ON FUNCTION public.encrypt(bytea, bytea, text) TO role_app_admin;
GRANT ALL ON FUNCTION public.encrypt(bytea, bytea, text) TO ttrpg_app;


--
-- TOC entry 5414 (class 0 OID 0)
-- Dependencies: 278
-- Name: FUNCTION encrypt_iv(bytea, bytea, bytea, text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.encrypt_iv(bytea, bytea, bytea, text) TO role_app_master;
GRANT ALL ON FUNCTION public.encrypt_iv(bytea, bytea, bytea, text) TO role_app_player;
GRANT ALL ON FUNCTION public.encrypt_iv(bytea, bytea, bytea, text) TO role_app_admin;
GRANT ALL ON FUNCTION public.encrypt_iv(bytea, bytea, bytea, text) TO ttrpg_app;


--
-- TOC entry 5415 (class 0 OID 0)
-- Dependencies: 322
-- Name: FUNCTION fn_acquire_map_draw_lock(p_map_id integer, p_layer text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.fn_acquire_map_draw_lock(p_map_id integer, p_layer text) TO ttrpg_app;


--
-- TOC entry 5416 (class 0 OID 0)
-- Dependencies: 316
-- Name: FUNCTION fn_auto_calculate_level_from_xp(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.fn_auto_calculate_level_from_xp() TO role_app_master;
GRANT ALL ON FUNCTION public.fn_auto_calculate_level_from_xp() TO role_app_player;
GRANT ALL ON FUNCTION public.fn_auto_calculate_level_from_xp() TO role_app_admin;
GRANT ALL ON FUNCTION public.fn_auto_calculate_level_from_xp() TO ttrpg_app;


--
-- TOC entry 5417 (class 0 OID 0)
-- Dependencies: 331
-- Name: FUNCTION fn_can_see_campaign(p_campaign_id integer, p_user_id integer); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.fn_can_see_campaign(p_campaign_id integer, p_user_id integer) TO role_app_master;
GRANT ALL ON FUNCTION public.fn_can_see_campaign(p_campaign_id integer, p_user_id integer) TO ttrpg_app;


--
-- TOC entry 5418 (class 0 OID 0)
-- Dependencies: 328
-- Name: FUNCTION fn_can_see_world(p_world_id integer, p_user_id integer); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.fn_can_see_world(p_world_id integer, p_user_id integer) TO role_app_master;


--
-- TOC entry 5419 (class 0 OID 0)
-- Dependencies: 299
-- Name: FUNCTION fn_check_character_world_match(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.fn_check_character_world_match() TO role_app_master;
GRANT ALL ON FUNCTION public.fn_check_character_world_match() TO role_app_player;
GRANT ALL ON FUNCTION public.fn_check_character_world_match() TO role_app_admin;
GRANT ALL ON FUNCTION public.fn_check_character_world_match() TO ttrpg_app;


--
-- TOC entry 5420 (class 0 OID 0)
-- Dependencies: 313
-- Name: FUNCTION fn_check_location_world_match(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.fn_check_location_world_match() TO role_app_master;
GRANT ALL ON FUNCTION public.fn_check_location_world_match() TO role_app_player;
GRANT ALL ON FUNCTION public.fn_check_location_world_match() TO role_app_admin;
GRANT ALL ON FUNCTION public.fn_check_location_world_match() TO ttrpg_app;


--
-- TOC entry 5421 (class 0 OID 0)
-- Dependencies: 300
-- Name: FUNCTION fn_check_participant_approved(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.fn_check_participant_approved() TO role_app_master;
GRANT ALL ON FUNCTION public.fn_check_participant_approved() TO role_app_player;
GRANT ALL ON FUNCTION public.fn_check_participant_approved() TO role_app_admin;
GRANT ALL ON FUNCTION public.fn_check_participant_approved() TO ttrpg_app;


--
-- TOC entry 5422 (class 0 OID 0)
-- Dependencies: 321
-- Name: FUNCTION fn_creatures_search_vector_update(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.fn_creatures_search_vector_update() TO ttrpg_app;


--
-- TOC entry 5423 (class 0 OID 0)
-- Dependencies: 314
-- Name: FUNCTION fn_deactivate_other_maps(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.fn_deactivate_other_maps() TO role_app_master;
GRANT ALL ON FUNCTION public.fn_deactivate_other_maps() TO role_app_player;
GRANT ALL ON FUNCTION public.fn_deactivate_other_maps() TO role_app_admin;
GRANT ALL ON FUNCTION public.fn_deactivate_other_maps() TO ttrpg_app;


--
-- TOC entry 5424 (class 0 OID 0)
-- Dependencies: 315
-- Name: FUNCTION fn_dnd_level_from_xp(xp integer); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.fn_dnd_level_from_xp(xp integer) TO role_app_master;
GRANT ALL ON FUNCTION public.fn_dnd_level_from_xp(xp integer) TO role_app_player;
GRANT ALL ON FUNCTION public.fn_dnd_level_from_xp(xp integer) TO role_app_admin;
GRANT ALL ON FUNCTION public.fn_dnd_level_from_xp(xp integer) TO ttrpg_app;


--
-- TOC entry 5425 (class 0 OID 0)
-- Dependencies: 329
-- Name: FUNCTION fn_is_campaign_owner(p_campaign_id integer, p_user_id integer); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.fn_is_campaign_owner(p_campaign_id integer, p_user_id integer) TO role_app_master;


--
-- TOC entry 5426 (class 0 OID 0)
-- Dependencies: 330
-- Name: FUNCTION fn_is_world_owner(p_world_id integer, p_user_id integer); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.fn_is_world_owner(p_world_id integer, p_user_id integer) TO role_app_master;
GRANT ALL ON FUNCTION public.fn_is_world_owner(p_world_id integer, p_user_id integer) TO ttrpg_app;


--
-- TOC entry 5427 (class 0 OID 0)
-- Dependencies: 317
-- Name: FUNCTION fn_location_path(location_id integer); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.fn_location_path(location_id integer) TO role_app_master;
GRANT ALL ON FUNCTION public.fn_location_path(location_id integer) TO role_app_player;
GRANT ALL ON FUNCTION public.fn_location_path(location_id integer) TO role_app_admin;
GRANT ALL ON FUNCTION public.fn_location_path(location_id integer) TO ttrpg_app;


--
-- TOC entry 5428 (class 0 OID 0)
-- Dependencies: 320
-- Name: FUNCTION fn_locations_search_vector_update(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.fn_locations_search_vector_update() TO ttrpg_app;


--
-- TOC entry 5429 (class 0 OID 0)
-- Dependencies: 298
-- Name: FUNCTION fn_map_tokens_version_update(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.fn_map_tokens_version_update() TO ttrpg_app;


--
-- TOC entry 5430 (class 0 OID 0)
-- Dependencies: 319
-- Name: FUNCTION fn_master_notes_search_vector_update(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.fn_master_notes_search_vector_update() TO ttrpg_app;


--
-- TOC entry 5431 (class 0 OID 0)
-- Dependencies: 333
-- Name: FUNCTION fn_move_player_map_token(p_token_id integer, p_map_id integer, p_campaign_id integer, p_user_id integer, p_x numeric, p_y numeric, p_version integer); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.fn_move_player_map_token(p_token_id integer, p_map_id integer, p_campaign_id integer, p_user_id integer, p_x numeric, p_y numeric, p_version integer) TO role_app_player;


--
-- TOC entry 5432 (class 0 OID 0)
-- Dependencies: 332
-- Name: FUNCTION fn_notify_map_update(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.fn_notify_map_update() TO ttrpg_app;


--
-- TOC entry 5433 (class 0 OID 0)
-- Dependencies: 318
-- Name: FUNCTION fn_npcs_search_vector_update(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.fn_npcs_search_vector_update() TO ttrpg_app;


--
-- TOC entry 5434 (class 0 OID 0)
-- Dependencies: 302
-- Name: FUNCTION fn_protect_builtin_content(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.fn_protect_builtin_content() TO role_app_master;
GRANT ALL ON FUNCTION public.fn_protect_builtin_content() TO role_app_player;
GRANT ALL ON FUNCTION public.fn_protect_builtin_content() TO role_app_admin;
GRANT ALL ON FUNCTION public.fn_protect_builtin_content() TO ttrpg_app;


--
-- TOC entry 5435 (class 0 OID 0)
-- Dependencies: 323
-- Name: FUNCTION fn_release_map_draw_lock(p_map_id integer, p_layer text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.fn_release_map_draw_lock(p_map_id integer, p_layer text) TO ttrpg_app;


--
-- TOC entry 5436 (class 0 OID 0)
-- Dependencies: 301
-- Name: FUNCTION fn_update_timestamp(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.fn_update_timestamp() TO role_app_master;
GRANT ALL ON FUNCTION public.fn_update_timestamp() TO role_app_player;
GRANT ALL ON FUNCTION public.fn_update_timestamp() TO role_app_admin;
GRANT ALL ON FUNCTION public.fn_update_timestamp() TO ttrpg_app;


--
-- TOC entry 5437 (class 0 OID 0)
-- Dependencies: 287
-- Name: FUNCTION fn_verify_password(p_email character varying, p_password text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.fn_verify_password(p_email character varying, p_password text) TO role_app_master;
GRANT ALL ON FUNCTION public.fn_verify_password(p_email character varying, p_password text) TO role_app_player;
GRANT ALL ON FUNCTION public.fn_verify_password(p_email character varying, p_password text) TO role_app_admin;
GRANT ALL ON FUNCTION public.fn_verify_password(p_email character varying, p_password text) TO ttrpg_app;


--
-- TOC entry 5438 (class 0 OID 0)
-- Dependencies: 280
-- Name: FUNCTION gen_random_bytes(integer); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.gen_random_bytes(integer) TO role_app_master;
GRANT ALL ON FUNCTION public.gen_random_bytes(integer) TO role_app_player;
GRANT ALL ON FUNCTION public.gen_random_bytes(integer) TO role_app_admin;
GRANT ALL ON FUNCTION public.gen_random_bytes(integer) TO ttrpg_app;


--
-- TOC entry 5439 (class 0 OID 0)
-- Dependencies: 281
-- Name: FUNCTION gen_random_uuid(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.gen_random_uuid() TO role_app_master;
GRANT ALL ON FUNCTION public.gen_random_uuid() TO role_app_player;
GRANT ALL ON FUNCTION public.gen_random_uuid() TO role_app_admin;
GRANT ALL ON FUNCTION public.gen_random_uuid() TO ttrpg_app;


--
-- TOC entry 5440 (class 0 OID 0)
-- Dependencies: 274
-- Name: FUNCTION gen_salt(text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.gen_salt(text) TO role_app_master;
GRANT ALL ON FUNCTION public.gen_salt(text) TO role_app_player;
GRANT ALL ON FUNCTION public.gen_salt(text) TO role_app_admin;
GRANT ALL ON FUNCTION public.gen_salt(text) TO ttrpg_app;


--
-- TOC entry 5441 (class 0 OID 0)
-- Dependencies: 275
-- Name: FUNCTION gen_salt(text, integer); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.gen_salt(text, integer) TO role_app_master;
GRANT ALL ON FUNCTION public.gen_salt(text, integer) TO role_app_player;
GRANT ALL ON FUNCTION public.gen_salt(text, integer) TO role_app_admin;
GRANT ALL ON FUNCTION public.gen_salt(text, integer) TO ttrpg_app;


--
-- TOC entry 5442 (class 0 OID 0)
-- Dependencies: 305
-- Name: FUNCTION hmac(bytea, bytea, text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.hmac(bytea, bytea, text) TO role_app_master;
GRANT ALL ON FUNCTION public.hmac(bytea, bytea, text) TO role_app_player;
GRANT ALL ON FUNCTION public.hmac(bytea, bytea, text) TO role_app_admin;
GRANT ALL ON FUNCTION public.hmac(bytea, bytea, text) TO ttrpg_app;


--
-- TOC entry 5443 (class 0 OID 0)
-- Dependencies: 304
-- Name: FUNCTION hmac(text, text, text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.hmac(text, text, text) TO role_app_master;
GRANT ALL ON FUNCTION public.hmac(text, text, text) TO role_app_player;
GRANT ALL ON FUNCTION public.hmac(text, text, text) TO role_app_admin;
GRANT ALL ON FUNCTION public.hmac(text, text, text) TO ttrpg_app;


--
-- TOC entry 5444 (class 0 OID 0)
-- Dependencies: 285
-- Name: FUNCTION pgp_armor_headers(text, OUT key text, OUT value text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.pgp_armor_headers(text, OUT key text, OUT value text) TO role_app_master;
GRANT ALL ON FUNCTION public.pgp_armor_headers(text, OUT key text, OUT value text) TO role_app_player;
GRANT ALL ON FUNCTION public.pgp_armor_headers(text, OUT key text, OUT value text) TO role_app_admin;
GRANT ALL ON FUNCTION public.pgp_armor_headers(text, OUT key text, OUT value text) TO ttrpg_app;


--
-- TOC entry 5445 (class 0 OID 0)
-- Dependencies: 294
-- Name: FUNCTION pgp_key_id(bytea); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.pgp_key_id(bytea) TO role_app_master;
GRANT ALL ON FUNCTION public.pgp_key_id(bytea) TO role_app_player;
GRANT ALL ON FUNCTION public.pgp_key_id(bytea) TO role_app_admin;
GRANT ALL ON FUNCTION public.pgp_key_id(bytea) TO ttrpg_app;


--
-- TOC entry 5446 (class 0 OID 0)
-- Dependencies: 288
-- Name: FUNCTION pgp_pub_decrypt(bytea, bytea); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.pgp_pub_decrypt(bytea, bytea) TO role_app_master;
GRANT ALL ON FUNCTION public.pgp_pub_decrypt(bytea, bytea) TO role_app_player;
GRANT ALL ON FUNCTION public.pgp_pub_decrypt(bytea, bytea) TO role_app_admin;
GRANT ALL ON FUNCTION public.pgp_pub_decrypt(bytea, bytea) TO ttrpg_app;


--
-- TOC entry 5447 (class 0 OID 0)
-- Dependencies: 290
-- Name: FUNCTION pgp_pub_decrypt(bytea, bytea, text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.pgp_pub_decrypt(bytea, bytea, text) TO role_app_master;
GRANT ALL ON FUNCTION public.pgp_pub_decrypt(bytea, bytea, text) TO role_app_player;
GRANT ALL ON FUNCTION public.pgp_pub_decrypt(bytea, bytea, text) TO role_app_admin;
GRANT ALL ON FUNCTION public.pgp_pub_decrypt(bytea, bytea, text) TO ttrpg_app;


--
-- TOC entry 5448 (class 0 OID 0)
-- Dependencies: 292
-- Name: FUNCTION pgp_pub_decrypt(bytea, bytea, text, text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.pgp_pub_decrypt(bytea, bytea, text, text) TO role_app_master;
GRANT ALL ON FUNCTION public.pgp_pub_decrypt(bytea, bytea, text, text) TO role_app_player;
GRANT ALL ON FUNCTION public.pgp_pub_decrypt(bytea, bytea, text, text) TO role_app_admin;
GRANT ALL ON FUNCTION public.pgp_pub_decrypt(bytea, bytea, text, text) TO ttrpg_app;


--
-- TOC entry 5449 (class 0 OID 0)
-- Dependencies: 289
-- Name: FUNCTION pgp_pub_decrypt_bytea(bytea, bytea); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.pgp_pub_decrypt_bytea(bytea, bytea) TO role_app_master;
GRANT ALL ON FUNCTION public.pgp_pub_decrypt_bytea(bytea, bytea) TO role_app_player;
GRANT ALL ON FUNCTION public.pgp_pub_decrypt_bytea(bytea, bytea) TO role_app_admin;
GRANT ALL ON FUNCTION public.pgp_pub_decrypt_bytea(bytea, bytea) TO ttrpg_app;


--
-- TOC entry 5450 (class 0 OID 0)
-- Dependencies: 291
-- Name: FUNCTION pgp_pub_decrypt_bytea(bytea, bytea, text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.pgp_pub_decrypt_bytea(bytea, bytea, text) TO role_app_master;
GRANT ALL ON FUNCTION public.pgp_pub_decrypt_bytea(bytea, bytea, text) TO role_app_player;
GRANT ALL ON FUNCTION public.pgp_pub_decrypt_bytea(bytea, bytea, text) TO role_app_admin;
GRANT ALL ON FUNCTION public.pgp_pub_decrypt_bytea(bytea, bytea, text) TO ttrpg_app;


--
-- TOC entry 5451 (class 0 OID 0)
-- Dependencies: 293
-- Name: FUNCTION pgp_pub_decrypt_bytea(bytea, bytea, text, text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.pgp_pub_decrypt_bytea(bytea, bytea, text, text) TO role_app_master;
GRANT ALL ON FUNCTION public.pgp_pub_decrypt_bytea(bytea, bytea, text, text) TO role_app_player;
GRANT ALL ON FUNCTION public.pgp_pub_decrypt_bytea(bytea, bytea, text, text) TO role_app_admin;
GRANT ALL ON FUNCTION public.pgp_pub_decrypt_bytea(bytea, bytea, text, text) TO ttrpg_app;


--
-- TOC entry 5452 (class 0 OID 0)
-- Dependencies: 309
-- Name: FUNCTION pgp_pub_encrypt(text, bytea); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.pgp_pub_encrypt(text, bytea) TO role_app_master;
GRANT ALL ON FUNCTION public.pgp_pub_encrypt(text, bytea) TO role_app_player;
GRANT ALL ON FUNCTION public.pgp_pub_encrypt(text, bytea) TO role_app_admin;
GRANT ALL ON FUNCTION public.pgp_pub_encrypt(text, bytea) TO ttrpg_app;


--
-- TOC entry 5453 (class 0 OID 0)
-- Dependencies: 311
-- Name: FUNCTION pgp_pub_encrypt(text, bytea, text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.pgp_pub_encrypt(text, bytea, text) TO role_app_master;
GRANT ALL ON FUNCTION public.pgp_pub_encrypt(text, bytea, text) TO role_app_player;
GRANT ALL ON FUNCTION public.pgp_pub_encrypt(text, bytea, text) TO role_app_admin;
GRANT ALL ON FUNCTION public.pgp_pub_encrypt(text, bytea, text) TO ttrpg_app;


--
-- TOC entry 5454 (class 0 OID 0)
-- Dependencies: 310
-- Name: FUNCTION pgp_pub_encrypt_bytea(bytea, bytea); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.pgp_pub_encrypt_bytea(bytea, bytea) TO role_app_master;
GRANT ALL ON FUNCTION public.pgp_pub_encrypt_bytea(bytea, bytea) TO role_app_player;
GRANT ALL ON FUNCTION public.pgp_pub_encrypt_bytea(bytea, bytea) TO role_app_admin;
GRANT ALL ON FUNCTION public.pgp_pub_encrypt_bytea(bytea, bytea) TO ttrpg_app;


--
-- TOC entry 5455 (class 0 OID 0)
-- Dependencies: 312
-- Name: FUNCTION pgp_pub_encrypt_bytea(bytea, bytea, text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.pgp_pub_encrypt_bytea(bytea, bytea, text) TO role_app_master;
GRANT ALL ON FUNCTION public.pgp_pub_encrypt_bytea(bytea, bytea, text) TO role_app_player;
GRANT ALL ON FUNCTION public.pgp_pub_encrypt_bytea(bytea, bytea, text) TO role_app_admin;
GRANT ALL ON FUNCTION public.pgp_pub_encrypt_bytea(bytea, bytea, text) TO ttrpg_app;


--
-- TOC entry 5456 (class 0 OID 0)
-- Dependencies: 286
-- Name: FUNCTION pgp_sym_decrypt(bytea, text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.pgp_sym_decrypt(bytea, text) TO role_app_master;
GRANT ALL ON FUNCTION public.pgp_sym_decrypt(bytea, text) TO role_app_player;
GRANT ALL ON FUNCTION public.pgp_sym_decrypt(bytea, text) TO role_app_admin;
GRANT ALL ON FUNCTION public.pgp_sym_decrypt(bytea, text) TO ttrpg_app;


--
-- TOC entry 5457 (class 0 OID 0)
-- Dependencies: 307
-- Name: FUNCTION pgp_sym_decrypt(bytea, text, text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.pgp_sym_decrypt(bytea, text, text) TO role_app_master;
GRANT ALL ON FUNCTION public.pgp_sym_decrypt(bytea, text, text) TO role_app_player;
GRANT ALL ON FUNCTION public.pgp_sym_decrypt(bytea, text, text) TO role_app_admin;
GRANT ALL ON FUNCTION public.pgp_sym_decrypt(bytea, text, text) TO ttrpg_app;


--
-- TOC entry 5458 (class 0 OID 0)
-- Dependencies: 306
-- Name: FUNCTION pgp_sym_decrypt_bytea(bytea, text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.pgp_sym_decrypt_bytea(bytea, text) TO role_app_master;
GRANT ALL ON FUNCTION public.pgp_sym_decrypt_bytea(bytea, text) TO role_app_player;
GRANT ALL ON FUNCTION public.pgp_sym_decrypt_bytea(bytea, text) TO role_app_admin;
GRANT ALL ON FUNCTION public.pgp_sym_decrypt_bytea(bytea, text) TO ttrpg_app;


--
-- TOC entry 5459 (class 0 OID 0)
-- Dependencies: 308
-- Name: FUNCTION pgp_sym_decrypt_bytea(bytea, text, text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.pgp_sym_decrypt_bytea(bytea, text, text) TO role_app_master;
GRANT ALL ON FUNCTION public.pgp_sym_decrypt_bytea(bytea, text, text) TO role_app_player;
GRANT ALL ON FUNCTION public.pgp_sym_decrypt_bytea(bytea, text, text) TO role_app_admin;
GRANT ALL ON FUNCTION public.pgp_sym_decrypt_bytea(bytea, text, text) TO ttrpg_app;


--
-- TOC entry 5460 (class 0 OID 0)
-- Dependencies: 282
-- Name: FUNCTION pgp_sym_encrypt(text, text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.pgp_sym_encrypt(text, text) TO role_app_master;
GRANT ALL ON FUNCTION public.pgp_sym_encrypt(text, text) TO role_app_player;
GRANT ALL ON FUNCTION public.pgp_sym_encrypt(text, text) TO role_app_admin;
GRANT ALL ON FUNCTION public.pgp_sym_encrypt(text, text) TO ttrpg_app;


--
-- TOC entry 5461 (class 0 OID 0)
-- Dependencies: 284
-- Name: FUNCTION pgp_sym_encrypt(text, text, text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.pgp_sym_encrypt(text, text, text) TO role_app_master;
GRANT ALL ON FUNCTION public.pgp_sym_encrypt(text, text, text) TO role_app_player;
GRANT ALL ON FUNCTION public.pgp_sym_encrypt(text, text, text) TO role_app_admin;
GRANT ALL ON FUNCTION public.pgp_sym_encrypt(text, text, text) TO ttrpg_app;


--
-- TOC entry 5462 (class 0 OID 0)
-- Dependencies: 283
-- Name: FUNCTION pgp_sym_encrypt_bytea(bytea, text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.pgp_sym_encrypt_bytea(bytea, text) TO role_app_master;
GRANT ALL ON FUNCTION public.pgp_sym_encrypt_bytea(bytea, text) TO role_app_player;
GRANT ALL ON FUNCTION public.pgp_sym_encrypt_bytea(bytea, text) TO role_app_admin;
GRANT ALL ON FUNCTION public.pgp_sym_encrypt_bytea(bytea, text) TO ttrpg_app;


--
-- TOC entry 5463 (class 0 OID 0)
-- Dependencies: 271
-- Name: FUNCTION pgp_sym_encrypt_bytea(bytea, text, text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.pgp_sym_encrypt_bytea(bytea, text, text) TO role_app_master;
GRANT ALL ON FUNCTION public.pgp_sym_encrypt_bytea(bytea, text, text) TO role_app_player;
GRANT ALL ON FUNCTION public.pgp_sym_encrypt_bytea(bytea, text, text) TO role_app_admin;
GRANT ALL ON FUNCTION public.pgp_sym_encrypt_bytea(bytea, text, text) TO ttrpg_app;


--
-- TOC entry 5464 (class 0 OID 0)
-- Dependencies: 226
-- Name: TABLE campaign_participants; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.campaign_participants TO ttrpg_app;
GRANT SELECT ON TABLE public.campaign_participants TO role_app_master;


--
-- TOC entry 5465 (class 0 OID 0)
-- Dependencies: 255
-- Name: TABLE campaign_visible_items; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.campaign_visible_items TO ttrpg_app;


--
-- TOC entry 5466 (class 0 OID 0)
-- Dependencies: 254
-- Name: TABLE campaign_visible_locations; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.campaign_visible_locations TO ttrpg_app;


--
-- TOC entry 5467 (class 0 OID 0)
-- Dependencies: 253
-- Name: TABLE campaign_visible_npcs; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.campaign_visible_npcs TO ttrpg_app;


--
-- TOC entry 5468 (class 0 OID 0)
-- Dependencies: 225
-- Name: TABLE campaigns; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.campaigns TO ttrpg_app;
GRANT SELECT ON TABLE public.campaigns TO role_app_master;


--
-- TOC entry 5470 (class 0 OID 0)
-- Dependencies: 224
-- Name: SEQUENCE campaigns_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.campaigns_id_seq TO ttrpg_app;
GRANT SELECT,USAGE ON SEQUENCE public.campaigns_id_seq TO role_app_master;


--
-- TOC entry 5471 (class 0 OID 0)
-- Dependencies: 245
-- Name: TABLE character_assignments; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.character_assignments TO ttrpg_app;
GRANT SELECT ON TABLE public.character_assignments TO role_app_master;


--
-- TOC entry 5472 (class 0 OID 0)
-- Dependencies: 244
-- Name: TABLE characters; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.characters TO ttrpg_app;
GRANT SELECT ON TABLE public.characters TO role_app_master;


--
-- TOC entry 5474 (class 0 OID 0)
-- Dependencies: 243
-- Name: SEQUENCE characters_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.characters_id_seq TO ttrpg_app;
GRANT SELECT,USAGE ON SEQUENCE public.characters_id_seq TO role_app_master;


--
-- TOC entry 5475 (class 0 OID 0)
-- Dependencies: 238
-- Name: TABLE creatures; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.creatures TO ttrpg_app;
GRANT SELECT ON TABLE public.creatures TO role_app_master;


--
-- TOC entry 5477 (class 0 OID 0)
-- Dependencies: 237
-- Name: SEQUENCE creatures_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.creatures_id_seq TO ttrpg_app;
GRANT SELECT,USAGE ON SEQUENCE public.creatures_id_seq TO role_app_master;


--
-- TOC entry 5478 (class 0 OID 0)
-- Dependencies: 221
-- Name: TABLE game_systems; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.game_systems TO ttrpg_app;


--
-- TOC entry 5480 (class 0 OID 0)
-- Dependencies: 220
-- Name: SEQUENCE game_systems_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.game_systems_id_seq TO ttrpg_app;
GRANT SELECT,USAGE ON SEQUENCE public.game_systems_id_seq TO role_app_master;


--
-- TOC entry 5481 (class 0 OID 0)
-- Dependencies: 240
-- Name: TABLE items; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.items TO ttrpg_app;


--
-- TOC entry 5483 (class 0 OID 0)
-- Dependencies: 239
-- Name: SEQUENCE items_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.items_id_seq TO ttrpg_app;
GRANT SELECT,USAGE ON SEQUENCE public.items_id_seq TO role_app_master;


--
-- TOC entry 5484 (class 0 OID 0)
-- Dependencies: 236
-- Name: TABLE locations; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.locations TO ttrpg_app;


--
-- TOC entry 5486 (class 0 OID 0)
-- Dependencies: 235
-- Name: SEQUENCE locations_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.locations_id_seq TO ttrpg_app;
GRANT SELECT,USAGE ON SEQUENCE public.locations_id_seq TO role_app_master;


--
-- TOC entry 5487 (class 0 OID 0)
-- Dependencies: 249
-- Name: TABLE map_tokens; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.map_tokens TO ttrpg_app;
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.map_tokens TO role_app_master;


--
-- TOC entry 5489 (class 0 OID 0)
-- Dependencies: 248
-- Name: SEQUENCE map_tokens_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.map_tokens_id_seq TO ttrpg_app;
GRANT SELECT,USAGE ON SEQUENCE public.map_tokens_id_seq TO role_app_master;


--
-- TOC entry 5490 (class 0 OID 0)
-- Dependencies: 247
-- Name: TABLE maps; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.maps TO ttrpg_app;
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.maps TO role_app_master;


--
-- TOC entry 5492 (class 0 OID 0)
-- Dependencies: 246
-- Name: SEQUENCE maps_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.maps_id_seq TO ttrpg_app;
GRANT SELECT,USAGE ON SEQUENCE public.maps_id_seq TO role_app_master;


--
-- TOC entry 5493 (class 0 OID 0)
-- Dependencies: 230
-- Name: TABLE master_notes; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.master_notes TO ttrpg_app;


--
-- TOC entry 5495 (class 0 OID 0)
-- Dependencies: 229
-- Name: SEQUENCE master_notes_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.master_notes_id_seq TO ttrpg_app;
GRANT SELECT,USAGE ON SEQUENCE public.master_notes_id_seq TO role_app_master;


--
-- TOC entry 5496 (class 0 OID 0)
-- Dependencies: 228
-- Name: TABLE note_sections; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.note_sections TO ttrpg_app;


--
-- TOC entry 5498 (class 0 OID 0)
-- Dependencies: 227
-- Name: SEQUENCE note_sections_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.note_sections_id_seq TO ttrpg_app;
GRANT SELECT,USAGE ON SEQUENCE public.note_sections_id_seq TO role_app_master;


--
-- TOC entry 5499 (class 0 OID 0)
-- Dependencies: 242
-- Name: TABLE npcs; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.npcs TO ttrpg_app;
GRANT SELECT ON TABLE public.npcs TO role_app_master;


--
-- TOC entry 5501 (class 0 OID 0)
-- Dependencies: 241
-- Name: SEQUENCE npcs_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.npcs_id_seq TO ttrpg_app;
GRANT SELECT,USAGE ON SEQUENCE public.npcs_id_seq TO role_app_master;


--
-- TOC entry 5502 (class 0 OID 0)
-- Dependencies: 251
-- Name: TABLE party_creatures; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.party_creatures TO ttrpg_app;


--
-- TOC entry 5504 (class 0 OID 0)
-- Dependencies: 250
-- Name: SEQUENCE party_creatures_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.party_creatures_id_seq TO ttrpg_app;
GRANT SELECT,USAGE ON SEQUENCE public.party_creatures_id_seq TO role_app_master;


--
-- TOC entry 5505 (class 0 OID 0)
-- Dependencies: 232
-- Name: TABLE party_note_sections; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.party_note_sections TO ttrpg_app;


--
-- TOC entry 5507 (class 0 OID 0)
-- Dependencies: 231
-- Name: SEQUENCE party_note_sections_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.party_note_sections_id_seq TO ttrpg_app;
GRANT SELECT,USAGE ON SEQUENCE public.party_note_sections_id_seq TO role_app_master;


--
-- TOC entry 5508 (class 0 OID 0)
-- Dependencies: 234
-- Name: TABLE party_notes; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.party_notes TO ttrpg_app;


--
-- TOC entry 5510 (class 0 OID 0)
-- Dependencies: 233
-- Name: SEQUENCE party_notes_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.party_notes_id_seq TO ttrpg_app;
GRANT SELECT,USAGE ON SEQUENCE public.party_notes_id_seq TO role_app_master;


--
-- TOC entry 5511 (class 0 OID 0)
-- Dependencies: 252
-- Name: TABLE shared_section_access; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.shared_section_access TO ttrpg_app;


--
-- TOC entry 5512 (class 0 OID 0)
-- Dependencies: 219
-- Name: TABLE users; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.users TO ttrpg_app;


--
-- TOC entry 5514 (class 0 OID 0)
-- Dependencies: 218
-- Name: SEQUENCE users_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.users_id_seq TO ttrpg_app;
GRANT SELECT,USAGE ON SEQUENCE public.users_id_seq TO role_app_master;


--
-- TOC entry 5515 (class 0 OID 0)
-- Dependencies: 258
-- Name: TABLE v_player_active_map; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT ON TABLE public.v_player_active_map TO role_app_player;


--
-- TOC entry 5516 (class 0 OID 0)
-- Dependencies: 223
-- Name: TABLE worlds; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.worlds TO ttrpg_app;
GRANT SELECT ON TABLE public.worlds TO role_app_master;


--
-- TOC entry 5517 (class 0 OID 0)
-- Dependencies: 256
-- Name: TABLE v_player_campaigns; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT ON TABLE public.v_player_campaigns TO role_app_player;


--
-- TOC entry 5518 (class 0 OID 0)
-- Dependencies: 259
-- Name: TABLE v_player_map_tokens; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT ON TABLE public.v_player_map_tokens TO role_app_player;


--
-- TOC entry 5519 (class 0 OID 0)
-- Dependencies: 257
-- Name: TABLE v_player_session_status; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT ON TABLE public.v_player_session_status TO role_app_player;


--
-- TOC entry 5521 (class 0 OID 0)
-- Dependencies: 222
-- Name: SEQUENCE worlds_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.worlds_id_seq TO ttrpg_app;
GRANT SELECT,USAGE ON SEQUENCE public.worlds_id_seq TO role_app_master;


-- Completed on 2026-12-21 18:05:04

--
-- PostgreSQL database dump complete
--

\unrestrict 0BjjMXYQp1Bd8bqXawLuFcoz5EKJpBSzupqB4NYox9ZZiTz6f44pr7fqrMN2Un3

