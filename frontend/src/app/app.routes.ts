import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';
import { guestGuard } from './guards/guest.guard';
import { GameBoardComponent } from './pages/game-board/game-board.component';
import { GameHistoryComponent } from './pages/game-history/game-history.component';
import { HomeComponent } from './pages/home/home.component';
import { LoginComponent } from './pages/login/login.component';
import { RegisterComponent } from './pages/register/register.component';
import { RoomLobbyComponent } from './pages/room-lobby/room-lobby.component';
import { StatsComponent } from './pages/stats/stats.component';

export const routes: Routes = [
  { path: 'login', component: LoginComponent, canActivate: [guestGuard] },
  { path: 'register', component: RegisterComponent, canActivate: [guestGuard] },
  { path: 'home', component: HomeComponent, canActivate: [authGuard] },
  { path: 'lobby/:roomCode', component: RoomLobbyComponent, canActivate: [authGuard] },
  { path: 'game/:roomCode', component: GameBoardComponent, canActivate: [authGuard] },
  { path: 'history', component: GameHistoryComponent, canActivate: [authGuard] },
  { path: 'stats', component: StatsComponent, canActivate: [authGuard] },
  { path: '', redirectTo: 'home', pathMatch: 'full' },
  { path: '**', redirectTo: 'home' },
];
