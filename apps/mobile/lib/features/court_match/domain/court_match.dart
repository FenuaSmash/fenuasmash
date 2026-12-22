import 'package:badminton_umpire/features/match_setup/domain/models/match_category.dart';

/// Status of a match on the court, as sent by the server. Only these three
/// statuses put a match on a court.
enum CourtMatchStatus {
  /// `CALLED`: the players are called to the court.
  called,

  /// `WARMUP`: the players warm up.
  warmup,

  /// `IN_PROGRESS`: being played.
  inProgress;

  static CourtMatchStatus? fromApi(Object? value) => switch (value) {
    'CALLED' => called,
    'WARMUP' => warmup,
    'IN_PROGRESS' => inProgress,
    _ => null,
  };
}

/// A match of a tie between two teams: its place in the line-ups and the
/// names of its players, read from `GET /ties/{id}/matches`.
class TieMatchInfo {
  const TieMatchInfo({
    required this.label,
    required this.discipline,
    required this.playersA,
    required this.playersB,
  });

  /// The discipline and its number in the tie: "MS1", "XD".
  final String label;

  /// `MS`, `WS`, `MD`, `WD`, `XD` or `OD`.
  final String discipline;

  /// "First Last" of each player of the side, in line-up order.
  final List<String> playersA;
  final List<String> playersB;

  /// Reads the entry of [matchId] in the answer of `GET /ties/{id}/matches`;
  /// null when it is not there or not readable.
  static TieMatchInfo? fromTieMatches(Object? json, String matchId) {
    if (json is! List) {
      return null;
    }
    for (final entry in json) {
      if (entry is! Map<String, dynamic>) {
        continue;
      }
      final match = entry['match'];
      if (match is! Map<String, dynamic> || match['id'] != matchId) {
        continue;
      }
      final label = entry['label'];
      final discipline = entry['discipline'];
      final playersA = _names(entry['playersA']);
      final playersB = _names(entry['playersB']);
      if (label is! String ||
          discipline is! String ||
          playersA == null ||
          playersB == null) {
        return null;
      }
      return TieMatchInfo(
        label: label,
        discipline: discipline,
        playersA: playersA,
        playersB: playersB,
      );
    }
    return null;
  }

  static List<String>? _names(Object? players) {
    if (players is! List) {
      return null;
    }
    final names = <String>[];
    for (final player in players) {
      if (player is! Map<String, dynamic> ||
          player['firstName'] is! String ||
          player['lastName'] is! String) {
        return null;
      }
      names.add('${player['firstName']} ${player['lastName']}');
    }
    return names;
  }

  @override
  bool operator ==(Object other) {
    return other is TieMatchInfo &&
        other.label == label &&
        other.discipline == discipline &&
        _sameList(other.playersA, playersA) &&
        _sameList(other.playersB, playersB);
  }

  @override
  int get hashCode => Object.hash(
    label,
    discipline,
    Object.hashAll(playersA),
    Object.hashAll(playersB),
  );

  static bool _sameList(List<String> a, List<String> b) {
    if (a.length != b.length) {
      return false;
    }
    for (var i = 0; i < a.length; i++) {
      if (a[i] != b[i]) {
        return false;
      }
    }
    return true;
  }
}

/// The match the organizer called to the court of the tablet.
///
/// The sides are registrations of the tournament: the tablet does not get the
/// names of the players, which the umpire types in when opening the match.
/// A match of a tie is the exception: the tablet reads the names of its
/// players in the line-ups ([tie]).
class CourtMatch {
  const CourtMatch({
    required this.id,
    required this.tournamentId,
    required this.eventId,
    required this.status,
    required this.stateVersion,
    this.round,
    this.games = const [],
    this.tournamentName,
    this.eventName,
    this.discipline,
    this.categoryLabel,
    this.tieId,
    this.tie,
  });

  final String id;
  final String tournamentId;
  final String eventId;
  final CourtMatchStatus status;
  final int stateVersion;

  /// Round in the draw, from 1; null when the match is not part of a draw.
  final int? round;

  /// Score of each game played or in progress, as known by the server.
  final List<({int a, int b})> games;

  /// Labels read from the tournament and the event; null when they could not
  /// be read.
  final String? tournamentName;
  final String? eventName;

  /// `MS`, `WS`, `MD`, `WD`, `XD` or `OD`.
  final String? discipline;

  /// E.g. "Cadet U17"; null for an open event.
  final String? categoryLabel;

  /// The tie the match belongs to, in a team competition; null otherwise.
  final String? tieId;

  /// The place of the match in the tie and its players; null when the match is
  /// not part of a tie, or when the line-ups could not be read.
  final TieMatchInfo? tie;

  /// The discipline of the match: the one of its tie slot, else the one of
  /// the event.
  String? get matchDiscipline => tie?.discipline ?? discipline;

  /// The category of the setup screen; null for open doubles (`OD`), which
  /// has no equivalent there.
  MatchCategory? get category => switch (matchDiscipline) {
    'MS' => MatchCategory.menSingles,
    'WS' => MatchCategory.womenSingles,
    'MD' => MatchCategory.menDoubles,
    'WD' => MatchCategory.womenDoubles,
    'XD' => MatchCategory.mixedDoubles,
    _ => null,
  };

  /// Whether the event is played in doubles, when it is known.
  bool? get isDoubles => matchDiscipline == null
      ? null
      : matchDiscipline != 'MS' && matchDiscipline != 'WS';

  /// Reads a `Match` of the API. Throws a [FormatException] when it is not
  /// one, or when the match is not on a court.
  factory CourtMatch.fromJson(Map<String, dynamic> json) {
    final status = CourtMatchStatus.fromApi(json['status']);
    final id = json['id'];
    final tournamentId = json['tournamentId'];
    final eventId = json['eventId'];
    final stateVersion = json['stateVersion'];
    final round = json['round'];
    final tieId = json['tieId'];
    if (status == null ||
        (tieId != null && tieId is! String) ||
        id is! String ||
        tournamentId is! String ||
        eventId is! String ||
        stateVersion is! int ||
        (round != null && round is! int)) {
      throw const FormatException('Not a match on a court');
    }
    final score = json['score'];
    final games = <({int a, int b})>[];
    if (score is Map<String, dynamic> && score['games'] is List) {
      for (final game in score['games'] as List) {
        if (game is Map<String, dynamic> &&
            game['a'] is int &&
            game['b'] is int) {
          games.add((a: game['a'] as int, b: game['b'] as int));
        }
      }
    }
    return CourtMatch(
      id: id,
      tournamentId: tournamentId,
      eventId: eventId,
      status: status,
      stateVersion: stateVersion,
      round: round as int?,
      games: games,
      tieId: tieId as String?,
    );
  }

  CourtMatch withLabels({
    String? tournamentName,
    String? eventName,
    String? discipline,
    String? categoryLabel,
  }) {
    return copyWith(
      tournamentName: tournamentName,
      eventName: eventName,
      discipline: discipline,
      categoryLabel: categoryLabel,
      tie: tie,
    );
  }

  CourtMatch copyWith({
    required String? tournamentName,
    required String? eventName,
    required String? discipline,
    required String? categoryLabel,
    required TieMatchInfo? tie,
  }) {
    return CourtMatch(
      id: id,
      tournamentId: tournamentId,
      eventId: eventId,
      status: status,
      stateVersion: stateVersion,
      round: round,
      games: games,
      tournamentName: tournamentName,
      eventName: eventName,
      discipline: discipline,
      categoryLabel: categoryLabel,
      tieId: tieId,
      tie: tie,
    );
  }

  /// Same match, same state and same labels.
  @override
  bool operator ==(Object other) {
    return other is CourtMatch &&
        other.id == id &&
        other.stateVersion == stateVersion &&
        other.status == status &&
        other.tournamentName == tournamentName &&
        other.eventName == eventName &&
        other.discipline == discipline &&
        other.categoryLabel == categoryLabel &&
        other.tieId == tieId &&
        other.tie == tie;
  }

  @override
  int get hashCode => Object.hash(
    id,
    stateVersion,
    status,
    tournamentName,
    eventName,
    discipline,
    categoryLabel,
    tieId,
    tie,
  );
}
